import { ApiError, apiClient, fijarContextoAgencia, limpiarContextoAgencia } from '@/shared/api'
import { RUTA_ELEGIR_ESPACIO } from '@/features/auth/lib/espacios'
import { AUTH_ENDPOINTS, atajosEntradaSchema, atajosResponseSchema, contextoAgenciasSchema, meResponseSchema, type LogoutResponse } from '@/features/auth/api/auth.contract'

/**
 * URL para iniciar sesión. Se usa como `href` (navegación completa): el backend responde con un 302
 * hacia el dominio de WorkOS, algo que un fetch/XHR no puede seguir.
 * `intento` (crearIntentoIngreso) vuelve solo con el aviso de bloqueo temporal.
 */
export function buildLoginUrl(returnTo?: string, intento?: string) {
  const destino = returnTo && returnTo !== '/' ? returnTo : RUTA_ELEGIR_ESPACIO
  return `${AUTH_ENDPOINTS.login}?${new URLSearchParams({ return_to: destino, ...(intento && { intento }) })}`
}

/**
 * Usuario de la sesión actual (la cookie viaja sola gracias a `withCredentials`).
 * Si la respuesta no tiene la forma esperada (p. ej. HTML porque el backend no está conectado),
 * se rechaza y la app avisa de que el servidor no responde.
 */
export async function getMe() {
  const { data, status } = await apiClient.get<unknown>(AUTH_ENDPOINTS.me, { timeout: 30_000 })
  const result = meResponseSchema.safeParse(data)
  if (!result.success) {
    throw new ApiError('No pudimos verificar tu sesión. Inténtalo más tarde.', status, 'respuesta_invalida')
  }
  fijarContextoAgencia(result.data.idAgencia)
  return result.data
}

export async function logout() {
  const { data } = await apiClient.post<LogoutResponse>(AUTH_ENDPOINTS.logout)
  limpiarContextoAgencia()
  return data
}


export async function obtenerContextoAgencias(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>('/api/v1/auth/agencias', { signal })
  return contextoAgenciasSchema.parse(data)
}
export async function seleccionarAgencia(idAgencia: string | null) {
  const { data } = await apiClient.post<unknown>('/api/v1/auth/agencia-activa', { idAgencia })
  return contextoAgenciasSchema.parse(data)
}

/** Renueva la sesión en WorkOS (204). Solo por una acción del usuario: cuenta como actividad. */
export async function refresh() {
  await apiClient.post(AUTH_ENDPOINTS.refresh)
}

export async function obtenerAtajos(signal?: AbortSignal): Promise<string[]> {
  const { data } = await apiClient.get<unknown>(AUTH_ENDPOINTS.atajos, { signal })
  return atajosResponseSchema.parse(data).atajos
}

export async function guardarAtajos(atajos: string[]): Promise<void> {
  const body = atajosEntradaSchema.parse({ atajos })
  await apiClient.put(AUTH_ENDPOINTS.atajos, body)
}
