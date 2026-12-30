import axios, { isAxiosError } from 'axios'

import { CONTEXTO_AGENCIA_DESACTUALIZADO, esLectura, toApiError, type ApiError } from '@/shared/api/errors'
import { fijarUltimoError } from '@/shared/api/ultimo-error'

/**
 * `shared` no conoce la feature de autenticación: ella registra aquí qué hacer cuando la API
 * responde 401 (ver `registerAuthHandlers` en features/auth).
 */
let agenciaPagina: string | null | undefined

/** Snapshot confirmado de esta pagina; no cambia durante un formulario abierto. */
export function fijarContextoAgencia(id: string | null) {
  if (agenciaPagina === undefined) agenciaPagina = id
}
export function limpiarContextoAgencia() { agenciaPagina = undefined }

let onUnauthorized: ((error: ApiError) => void) | null = null
let onForbidden: ((url?: string) => Promise<void>) | null = null
let onAgenciaCambiada: (() => void) | null = null

export function setUnauthorizedHandler(handler: (error: ApiError) => void) {
  onUnauthorized = handler
}

export function setForbiddenHandler(handler: (url?: string) => Promise<void>) {
  onForbidden = handler
}

export function setAgenciaCambiadaHandler(handler: () => void) {
  onAgenciaCambiada = handler
}

/**
 * Sin `baseURL`: todas las rutas son relativas (`/api/v1/...`) y van al mismo origen de la SPA.
 * En desarrollo las reenvía el proxy de Vite y en producción el Worker de Cloudflare (worker/index.ts),
 * así que la cookie httpOnly `__Host-session` viaja sola, sin CORS ni credenciales cross-origin.
 */
export const apiClient = axios.create({
  headers: { 'Content-Type': 'application/json' },
  // Distingue el tiempo agotado (ETIMEDOUT) de una petición que el navegador interrumpió
  transitional: { ...axios.defaults.transitional, clarifyTimeoutError: true },
})

const ESPERA_LECTURA_MS = 60_000
/**
 * Escrituras y archivos. Azure corta a los 230 s: el navegador espera un poco más para no darse por
 * vencido con una operación que el servidor todavía puede terminar.
 */
const ESPERA_LARGA_MS = 240_000

apiClient.interceptors.request.use((config) => {
  if (typeof globalThis.crypto?.randomUUID === 'function') config.headers.set('X-Request-Id', crypto.randomUUID(), false)
  if (agenciaPagina !== undefined && ['post', 'put', 'patch', 'delete'].includes((config.method ?? 'get').toLowerCase())) {
    config.headers.set('X-Agencia-Contexto', agenciaPagina ?? 'global')
  }
  if (!config.timeout) {
    const esArchivo = config.responseType === 'blob' || config.responseType === 'text'
    config.timeout = esLectura(config.method) && !esArchivo ? ESPERA_LECTURA_MS : ESPERA_LARGA_MS
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => {
    if (!esLectura(response.config?.method)) fijarUltimoError(null)
    return response
  },
  async (error) => {
    if (isAxiosError(error) && error.response?.data instanceof Blob) {
      try {
        const texto = await error.response.data.text()
        error.response.data = JSON.parse(texto) as unknown
      } catch {
        // Si el blob no es JSON válido, toApiError usará el fallback por status
      }
    }
    const apiError = toApiError(error)
    if (isAxiosError(error) && !esLectura(error.config?.method) && apiError.traceId && apiError.status !== 401) {
      fijarUltimoError(apiError)
    }
    // No hay refresh en el cliente: el backend renueva la sesión sellada por su cuenta.
    // Si aun así responde 401, la sesión terminó; el motivo viene en `code`.
    if (apiError.status === 401) onUnauthorized?.(apiError)
    // Releer el acceso no repite la petición que falló (podría ser una escritura).
    if (apiError.status === 403) await onForbidden?.(error.config?.url)
    if (apiError.code === CONTEXTO_AGENCIA_DESACTUALIZADO) onAgenciaCambiada?.()
    return Promise.reject(apiError)
  },
)
