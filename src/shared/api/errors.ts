import { isAxiosError } from 'axios'

// Error normalizado de la API. Soporta:
//   - ProblemDetails (RFC 9457): { "type", "title", "status", "detail", "instance", ...extensiones (p. ej. "codigo") }
//     con la extensión "errors": [{ "field", "message" }] para los errores por campo (400/409/422)
//   - HTTPException de FastAPI:  { "detail": "mensaje" } o { "detail": { "code": "...", "message": "..." } }
//   - Validación 422 de FastAPI: { "detail": [{ "loc": [...], "msg": "...", "type": "..." }] }
/** Error de un campo concreto del body (ProblemDetails → `errors`) */
export interface ApiFieldError {
  field: string
  message: string
}

export class ApiError extends Error {
  readonly status: number | null
  readonly code: string
  /** Errores por campo que envió el backend; vacío si no hay */
  readonly fields: readonly ApiFieldError[]
  readonly traceId?: string
  readonly bloqueos: readonly string[]
  /** Lo que hacía falta cubrir, como texto decimal (FONDOS_INSUFICIENTES del retiro) */
  readonly montoRequerido?: string

  constructor(message: string, status: number | null, code: string, fields: readonly ApiFieldError[] = [], traceId?: string, bloqueos: readonly string[] = [], montoRequerido?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
    this.traceId = traceId
    this.bloqueos = bloqueos
    this.montoRequerido = montoRequerido
  }
}

const TRACE_ID = /^[A-Za-z0-9._-]{8,64}$/
const MONTO_DECIMAL = /^\d{1,15}\.\d{2}$/
const DEFAULT_MESSAGE = 'Ocurrió un error inesperado. Inténtalo nuevamente.'
const NETWORK_MESSAGE = 'No pudimos conectarnos con el servidor. Revisa tu conexión.'
const MENSAJE_LECTURA_AGOTADA = 'El servidor tardó demasiado en responder. Inténtalo de nuevo.'
/** El servidor pudo haber terminado: repetir sin mirar duplicaría la operación. */
const MENSAJE_ESCRITURA_AGOTADA = 'El servidor tardó demasiado en responder. Antes de repetir, comprueba si la operación quedó registrada.'

const MENSAJES_PROPIOS = [DEFAULT_MESSAGE, NETWORK_MESSAGE, MENSAJE_LECTURA_AGOTADA, MENSAJE_ESCRITURA_AGOTADA] as const

/** Texto que escribió el front, no el servidor (corte, tiempo agotado, fallo inesperado): el único que la interfaz puede traducir. */
export function mensajePropio({ status, message }: Pick<ApiError, 'status' | 'message'>) {
  if (status === null) return MENSAJES_PROPIOS.find((mensaje) => mensaje === message)
  return Object.values(MENSAJES_RESTRICCION).find((mensaje) => mensaje === message)
}

/** E4-08 (#386) · Lo responde cualquier operación de dinero mientras la contabilidad no tenga inicio */
export const MENSAJE_APERTURA_REQUERIDA = 'Falta el asiento de apertura o confirmar el inicio desde cero.'

/** La sesión ya trabaja en otra agencia: el servidor no acepta escrituras de una página abierta en la anterior */
export const CONTEXTO_AGENCIA_DESACTUALIZADO = 'CONTEXTO_AGENCIA_DESACTUALIZADO'

/** PAR-I01 · Restricciones de la cooperativa que frenan aperturas, ventanilla, créditos y cualquier movimiento */
const MENSAJES_RESTRICCION = {
  OPERACION_SOLO_SOCIOS: 'La cooperativa es cerrada: el cliente necesita su cuenta de certificados de aportación, con el primer aporte, para operar.',
  AUTORIZACION_TERCEROS_REQUERIDA: 'El cliente no tiene certificados de aportación y la cooperativa no registra autorización para operar con terceros. Abre su cuenta de certificados de aportación o pide a un administrador que registre la autorización en los datos de la cooperativa.',
  OPERACION_NO_AUTORIZADA: 'La cooperativa no tiene autorizada esta operación.',
} as const

/** El texto de una restricción cuando solo llega el código (p. ej. el `codigoError` de una solicitud) */
export function mensajeRestriccion(codigo: string | null) {
  return codigo && Object.hasOwn(MENSAJES_RESTRICCION, codigo) ? MENSAJES_RESTRICCION[codigo as keyof typeof MENSAJES_RESTRICCION] : undefined
}

/** Códigos que pueden salir de cualquier módulo: el mismo texto en toda la aplicación */
const MENSAJES_GLOBALES: Readonly<Record<string, string>> = {
  ...MENSAJES_RESTRICCION,
  APERTURA_REQUERIDA: MENSAJE_APERTURA_REQUERIDA,
  [CONTEXTO_AGENCIA_DESACTUALIZADO]: 'Cambió tu agencia de trabajo. Recarga la página y vuelve a intentarlo.',
}

interface ApiErrorBody {
  traceId?: string
  title?: string
  codigo?: string
  code?: string
  detail?: string | { code?: string; message?: string } | Array<{ msg?: string }>
  errors?: unknown
  bloqueos?: unknown
  montoRequerido?: unknown
}

/** Solo las entradas con `field` y `message` de texto: el resto se ignora */
function readFieldErrors(errors: unknown): ApiFieldError[] {
  if (!Array.isArray(errors)) return []
  return errors.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return []
    const { field, message } = item as Record<string, unknown>
    return typeof field === 'string' && typeof message === 'string' ? [{ field, message }] : []
  })
}

/**
 * Una descarga pedida con `responseType: 'text'` (CSV) recibe el ProblemDetails del error como
 * texto: se interpreta como JSON para conservar el mensaje y el código reales del backend.
 */
function leerCuerpo(data: unknown): ApiErrorBody | undefined {
  if (typeof data !== 'string') return (data ?? undefined) as ApiErrorBody | undefined
  try {
    const valor: unknown = JSON.parse(data)
    return typeof valor === 'object' && valor !== null ? (valor as ApiErrorBody) : undefined
  } catch {
    return undefined
  }
}

/** Repetir una lectura no tiene consecuencias; repetir una escritura, sí. */
export const esLectura = (metodo = 'get') => ['get', 'head'].includes(metodo.toLowerCase())

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (!isAxiosError<ApiErrorBody>(error)) return new ApiError(DEFAULT_MESSAGE, null, 'unknown')
  if (!error.response) {
    if (error.code !== 'ETIMEDOUT') return new ApiError(NETWORK_MESSAGE, null, 'network_error')
    const mensaje = esLectura(error.config?.method) ? MENSAJE_LECTURA_AGOTADA : MENSAJE_ESCRITURA_AGOTADA
    return new ApiError(mensaje, null, 'tiempo_agotado')
  }

  const { status, headers } = error.response
  const data = leerCuerpo(error.response.data)
  const detail = data?.detail
  const code = data?.codigo ?? data?.code ?? `http_${status}`
  const fields = readFieldErrors(data?.errors)
  // E0-13: el cuerpo (Problem Details) o, si no lo trae, la cabecera X-Request-Id; solo si tiene forma segura
  const candidato = typeof data?.traceId === 'string' ? data.traceId : headers?.['x-request-id']
  const traceId = typeof candidato === 'string' && TRACE_ID.test(candidato) ? candidato : undefined

  const bloqueos = (status === 409 || status === 422) && Array.isArray(data?.bloqueos)
    ? data.bloqueos.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : []
  const montoRequerido = typeof data?.montoRequerido === 'string' && MONTO_DECIMAL.test(data.montoRequerido)
    ? data.montoRequerido
    : undefined
  const crear = (mensaje: string, codigo = code) =>
    new ApiError(MENSAJES_GLOBALES[codigo] ?? mensaje, status, codigo, fields, traceId, bloqueos, montoRequerido)

  if (typeof detail === 'string') return crear(detail)
  if (Array.isArray(detail)) {
    return new ApiError(detail[0]?.msg ?? DEFAULT_MESSAGE, status, 'validation_error', [], traceId)
  }
  if (detail) return crear(detail.message ?? DEFAULT_MESSAGE, detail.code ?? code)
  return crear(data?.title ?? DEFAULT_MESSAGE)
}
