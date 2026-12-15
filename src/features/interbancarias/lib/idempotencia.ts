import { ApiError } from '@/shared/api'
import { useAuthStore } from '@/features/auth'

/**
 * Claves `Idempotency-Key` de las escrituras interbancarias.
 *
 * La clave se asocia a la organización, el usuario, la agencia, la operación y la huella SHA-256 del cuerpo (o de los
 * bytes del archivo). Mientras la respuesta sea incierta (sin conexión, 5xx transitorio o «vuelva a intentar con la misma
 * clave»), repetir la misma operación reutiliza la misma clave: el backend devuelve lo ya registrado en lugar de duplicar
 * el débito o el lote. Una respuesta definitiva la libera.
 *
 * Almacenamiento (ASVS 14.3.3): sessionStorage, que es de la pestaña y no se comparte con otras pestañas ni navegadores.
 * Solo se guardan la clave aleatoria y la fecha; el índice lleva la huella, nunca importes, cuentas ni nombres. Las
 * entradas caducan a las 12 horas y se borran todas al cerrar la sesión o al cambiar de usuario.
 */

const PREFIJO = 'tib:clave:'
const VIGENCIA_MS = 12 * 60 * 60 * 1000
const PATRON_CLAVE = /^[a-zA-Z0-9_.:-]{1,80}$/
/** Códigos con los que el backend pide repetir con la misma clave */
const REINTENTAR_MISMA_CLAVE = new Set(['RECEPCION_OCUPADA', 'LOTE_EN_PROCESO', 'NUMERACION_NO_DISPONIBLE'])
/** 503 en los que la transacción se revirtió sin registrar nada: no son inciertos */
const DEFINITIVOS = new Set(['CONFIGURACION_INTERBANCARIA_INCOMPLETA', 'USUARIO_EN_CONCILIACION'])

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

const memoria = new Map<string, string>()
const enMemoria: Almacen = {
  getItem: (k) => memoria.get(k) ?? null,
  setItem: (k, v) => void memoria.set(k, v),
  removeItem: (k) => void memoria.delete(k),
  key: (i) => [...memoria.keys()][i] ?? null,
  get length() {
    return memoria.size
  },
}

function almacen(): Almacen {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage
  } catch {
    // Almacenamiento bloqueado: la clave vive solo en memoria de esta pestaña
  }
  return enMemoria
}

/** Borra las claves interbancarias de esta pestaña (todas o solo las caducadas) */
export function limpiarClaves(soloCaducadas = false) {
  const a = almacen()
  const ahora = Date.now()
  const indices: string[] = []
  for (let i = 0; i < a.length; i++) {
    const k = a.key(i)
    if (k?.startsWith(PREFIJO)) indices.push(k)
  }
  for (const k of indices) {
    if (!soloCaducadas || !(leer(a.getItem(k), ahora))) a.removeItem(k)
  }
}

function leer(valor: string | null, ahora: number): string | null {
  if (!valor) return null
  try {
    const { clave, creado } = JSON.parse(valor) as { clave?: unknown; creado?: unknown }
    if (typeof clave !== 'string' || !PATRON_CLAVE.test(clave) || typeof creado !== 'number') return null
    return ahora - creado < VIGENCIA_MS ? clave : null
  } catch {
    return null
  }
}

// Cerrar sesión, expirarla o entrar con otro usuario descarta todas las claves pendientes de la pestaña
useAuthStore.subscribe((actual, anterior) => {
  const quien = (u: typeof actual.user) => (u ? `${u.idOrganizacion ?? ''}|${u.idUsuario}` : null)
  if (actual.status === 'anonymous' || (anterior.user && quien(actual.user) !== quien(anterior.user))) limpiarClaves()
})

const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('')

/** JSON con las claves ordenadas: dos cuerpos iguales dan la misma huella */
export function serializarEstable(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(serializarEstable).join(',')}]`
  if (valor && typeof valor === 'object') {
    const entradas = Object.entries(valor as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entradas.map(([k, v]) => `${JSON.stringify(k)}:${serializarEstable(v)}`).join(',')}}`
  }
  return JSON.stringify(valor)
}

export async function sha256Hex(datos: ArrayBuffer | Uint8Array | string): Promise<string> {
  const bytes = typeof datos === 'string' ? new TextEncoder().encode(datos) : datos
  return hex(await crypto.subtle.digest('SHA-256', bytes as BufferSource))
}

/** Alcance de la sesión vigente: organización y usuario. Sin sesión no se emiten claves */
function alcanceSesion(): string {
  const user = useAuthStore.getState().user
  if (!user) throw new ApiError('La sesión terminó. Vuelve a ingresar antes de repetir la operación.', 401, 'SESION_REQUERIDA')
  return `${encodeURIComponent(user.idOrganizacion ?? '-')}:${encodeURIComponent(user.idUsuario)}`
}

const indice = (agencia: string, operacion: string, huella: string) => `${PREFIJO}${alcanceSesion()}:${agencia}:${operacion}:${huella}`

export interface ClaveOperacion {
  clave: string
  /** Llamar con la respuesta o el error: decide si la clave se conserva para reintentar */
  cerrar: (error?: unknown) => void
}

/**
 * Clave para una escritura. `operacion` distingue el recurso (p. ej. `orden`, `resultado:15`) y `huella` el contenido.
 * Si ya existe una clave vigente para la misma sesión, agencia, operación y contenido, se reutiliza.
 */
export function claveParaOperacion(agencia: string, operacion: string, huella: string): ClaveOperacion {
  limpiarClaves(true)
  const a = almacen()
  const k = indice(agencia, operacion, huella)
  let clave = leer(a.getItem(k), Date.now())
  if (!clave) {
    clave = `tib-${crypto.randomUUID()}`
    a.setItem(k, JSON.stringify({ clave, creado: Date.now() }))
  }
  return {
    clave,
    cerrar: (error) => {
      if (error !== undefined && esIncierta(error)) return
      a.removeItem(k)
    },
  }
}

/** ¿Hay en esta pestaña una clave vigente para alguna variante de la operación? (p. ej. `resultado:15`) */
export function hayClavePendiente(agencia: string, operacion: string): boolean {
  let prefijo: string
  try {
    prefijo = `${PREFIJO}${alcanceSesion()}:${agencia}:${operacion}:`
  } catch {
    return false
  }
  const a = almacen()
  const ahora = Date.now()
  for (let i = 0; i < a.length; i++) {
    const k = a.key(i)
    if (k?.startsWith(prefijo) && leer(a.getItem(k), ahora)) return true
  }
  return false
}

/** Sin respuesta, 5xx transitorio, 408/429 o un código que pide repetir: no se sabe si la operación quedó registrada */
export function esIncierta(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true
  if (error.status === null) return true
  if (DEFINITIVOS.has(error.code)) return false
  if (error.status >= 500 || error.status === 408 || error.status === 429) return true
  return REINTENTAR_MISMA_CLAVE.has(error.code)
}
