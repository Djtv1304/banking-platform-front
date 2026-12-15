import { z } from 'zod'

/*
 * Contrato de E7-14 y E7-15 (backend `feat/e7-transferencias-interbancarias`, c10b6e52):
 * Backend/app/modules/interbancarias/router.py y contratos.py, y Backend/contract/interbancarias.json.
 *
 * - Todas las rutas usan la agencia operativa de la sesión: sin agencia asignada → 403 AGENCIA_NO_AUTORIZADA.
 * - Los POST de alta, lote, resultado, recepción y tránsito exigen `Idempotency-Key` (^[a-zA-Z0-9_.:-]{1,80}$).
 *   La misma clave y el mismo cuerpo devuelven la operación ya registrada; otro cuerpo con la clave → 409.
 * - 202 = solicitud aceptada. El movimiento financiero se aplica después (aprobación E0-08 y trabajos durables):
 *   la interfaz sigue la intención, la orden, el lote o la resolución hasta que el backend informe su estado.
 * - Banderas FUNCION_INTERBANCARIA_SALIDA y FUNCION_INTERBANCARIA_RECEPCION apagadas por defecto: la admisión
 *   responde 404 FUNCION_NO_DISPONIBLE. No hay consulta pública de banderas; las consultas siguen disponibles.
 * - Límites de archivo (E0-09 TIB_ARCHIVO_MAX_BYTES / TIB_ARCHIVO_MAX_LINEAS) los aplica el servidor por agencia;
 *   el contrato no los publica. Aquí solo se descarta lo que supera el máximo técnico (1 048 576 bytes).
 * - El dinero llega como texto decimal ("1250.00"); se envía como texto con dos decimales.
 */

const BASE = '/api/v1/interbancarias'

export const INTERBANCARIAS_ENDPOINTS = {
  instituciones: `${BASE}/instituciones`,
  ordenes: `${BASE}/ordenes`,
  orden: (idOrden: number) => `${BASE}/ordenes/${idOrden}`,
  intencion: (idIntencion: string) => `${BASE}/intenciones/${encodeURIComponent(idIntencion)}`,
  cancelacion: (idOrden: number) => `${BASE}/ordenes/${idOrden}/cancelacion`,
  resultado: (idOrden: number) => `${BASE}/ordenes/${idOrden}/resultado`,
  lotes: `${BASE}/lotes`,
  archivoLote: (idLote: number) => `${BASE}/lotes/${idLote}/archivo`,
  motivosRechazo: `${BASE}/motivos-rechazo`,
  recibidas: `${BASE}/recibidas`,
  recibidasLotes: `${BASE}/recibidas/lotes`,
  loteRecibido: (idLote: number) => `${BASE}/recibidas/lotes/${idLote}`,
  asignacion: (idRecibida: number) => `${BASE}/recibidas/${idRecibida}/asignacion`,
  devolucion: (idRecibida: number) => `${BASE}/recibidas/${idRecibida}/devolucion`,
  resolucion: (idResolucion: number) => `${BASE}/recibidas/resoluciones/${idResolucion}`,
} as const

/** Roles que el backend exige además del permiso (ordenes.ROLES y recepcion.ROLES) */
export const ROLES_CREAR_ORDEN = ['ASESOR', 'CAJERO'] as const
export const ROLES_PREPARAR_RECIBIDAS = ['CONTADOR', 'SUPERVISOR'] as const

/** Cursor: el backend devuelve como máximo 100 filas por consulta */
export const TAMANO_PAGINA_CURSOR = 100

/** Máximo técnico del backend (archivo_recibido.MAX_BYTES). El límite efectivo de la agencia puede ser menor */
export const MAX_BYTES_TECNICO = 1_048_576
export const COLUMNAS_CSV = ['cuenta_destino', 'monto', 'ordenante', 'referencia'] as const

export const PATRON_CUENTA_DESTINO = /^[0-9]{5,20}$/
export const PATRON_TIPO_CUENTA = /^[A-Za-z0-9_-]{1,20}$/
export const PATRON_REFERENCIA = /^[A-Za-z0-9_.:/-]{1,80}$/
export const PATRON_MOTIVO_RECHAZO = /^[A-Za-z0-9_.-]{1,30}$/
export const PATRON_TIPO_DOCUMENTO = /^[A-Z0-9]{1,10}$/
export const PATRON_CLAVE = /^[a-zA-Z0-9_.:-]{1,80}$/

/** Decimal del backend: texto o número; se conserva como texto para no perder precisión */
const decimal = z.union([z.string(), z.number()]).transform((v) => (typeof v === 'number' ? v.toFixed(2) : v))
const id = z.number().int().positive()

export const ESTADOS_ORDEN = ['Creada', 'Aprobada', 'Enviada', 'Confirmada', 'Rechazada', 'Cancelada'] as const
export type EstadoOrden = (typeof ESTADOS_ORDEN)[number]

export const institucionSchema = z.object({ idInstitucion: id, codigo: z.string(), nombre: z.string() })
export type Institucion = z.infer<typeof institucionSchema>

export const altaAceptadaSchema = z.object({
  idIntencion: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i),
  idOrden: id.nullish(),
  idSolicitud: id.nullish(),
  estado: z.enum(['AutorizacionMonetaria', 'OrdenCreada']),
  estadoTrabajo: z.string().nullish(),
  estadoDecision: z.string().nullish(),
})
export type AltaAceptada = z.infer<typeof altaAceptadaSchema>

export const ordenResumenSchema = z.object({
  idOrden: id,
  estado: z.enum(ESTADOS_ORDEN),
  idAgencia: z.string(),
  idInstitucion: id,
  principal: decimal,
  fechaUtc: z.string(),
  idTransaccion: z.number().int(),
})
export type OrdenResumen = z.infer<typeof ordenResumenSchema>

export const eventoOrdenSchema = z.object({
  evento: z.string(),
  estadoAnterior: z.string().nullish(),
  estadoNuevo: z.string().nullish(),
  fechaUtc: z.string(),
  codigoMotivo: z.string().nullish(),
})
export type EventoOrden = z.infer<typeof eventoOrdenSchema>

export const ordenDetalleSchema = ordenResumenSchema.extend({
  idLote: id.nullish(),
  estadoResultado: z.string().nullish(),
  idSolicitud: id.nullish(),
  estadoRecuperacion: z.string().nullish(),
  estadoCancelacion: z.string().nullish(),
  estadoReintegro: z.string().nullish(),
  historial: z.array(eventoOrdenSchema),
})
export type OrdenDetalle = z.infer<typeof ordenDetalleSchema>

export const cancelacionAceptadaSchema = z.object({ idOrden: id, idTrabajo: id })

export const loteSchema = z.object({
  idLote: id,
  idAgencia: z.string(),
  corte: z.string(),
  versionFormato: z.string(),
  cantidad: z.number().int(),
  montoTotal: decimal,
  sha256: z.string(),
})
export type Lote = z.infer<typeof loteSchema>

export const motivoRechazoSchema = z.object({ codigo: z.string(), descripcion: z.string() })
export type MotivoRechazo = z.infer<typeof motivoRechazoSchema>

export const resultadoAceptadoSchema = z.object({ idOrden: id, estado: z.enum(['Pendiente', 'Revision', 'Hecho']) })
export type ResultadoAceptado = z.infer<typeof resultadoAceptadoSchema>

export const loteRecibidoSchema = z.object({
  idLote: id,
  estado: z.string(),
  cantidad: z.number().int(),
  montoTotal: decimal,
  sha256: z.string(),
  versionFormato: z.string(),
  idSolicitud: id.nullish(),
  estadoAprobacion: z.string().nullish(),
  estadoRecuperacion: z.string().nullish(),
})
export type LoteRecibido = z.infer<typeof loteRecibidoSchema>

export const ESTADOS_RECIBIDA = ['Pendiente', 'Aplicada', 'EnTransito', 'Asignada', 'Devuelta', 'Rechazada'] as const
export type EstadoRecibida = (typeof ESTADOS_RECIBIDA)[number]

export const recibidaResumenSchema = z.object({
  idRecibida: id,
  idLote: id,
  numeroLinea: z.number().int(),
  monto: decimal,
  estado: z.string(),
  validacion: z.string(),
  motivo: z.string().nullish(),
})
export type RecibidaResumen = z.infer<typeof recibidaResumenSchema>

export const resolucionSchema = z.object({
  idResolucion: id,
  idRecibida: id,
  tipo: z.enum(['Asignacion', 'Devolucion']),
  estado: z.enum(['Pendiente', 'Aplicada', 'Rechazada', 'Cancelada', 'Revision', 'Fallida']),
  idSolicitud: id.nullish(),
  estadoTrabajo: z.string().nullish(),
  estadoDecision: z.string().nullish(),
  codigoError: z.string().nullish(),
})
export type Resolucion = z.infer<typeof resolucionSchema>

/* ---------- Cuerpos de petición (extra="forbid" en el backend: solo estos campos) ---------- */

const texto150 = z.string().trim().min(1, 'Obligatorio.').max(150, 'Máximo 150 caracteres.')
/** Dos decimales como máximo, mayor que cero (max_digits=18) */
export const montoTexto = z.string().regex(/^\d{1,16}\.\d{2}$/, 'Monto inválido.').refine((v) => Number(v) > 0, 'Debe ser mayor que cero.')

export const altaOrdenSchema = z.object({
  idCuentaOrigen: z.number().int().positive().max(2147483647),
  idInstitucion: z.number().int().positive().max(2147483647),
  cuentaDestino: z.string().regex(PATRON_CUENTA_DESTINO, 'Entre 5 y 20 dígitos.'),
  tipoCuentaDestino: z.string().regex(PATRON_TIPO_CUENTA, 'Letras, dígitos, _ o -, hasta 20.'),
  documentoBeneficiario: z.object({
    tipoDocumento: z.string().regex(PATRON_TIPO_DOCUMENTO, 'Tipo de documento inválido.'),
    numero: z.string().trim().min(1, 'Obligatorio.').max(20, 'Máximo 20 caracteres.'),
  }),
  nombreBeneficiario: texto150,
  concepto: texto150,
  monto: montoTexto,
})
export type AltaOrdenBody = z.infer<typeof altaOrdenSchema>

export const resultadoOrdenSchema = z.discriminatedUnion('resultado', [
  z.object({ resultado: z.literal('Confirmada'), referencia: z.string().regex(PATRON_REFERENCIA, 'Referencia inválida.') }),
  z.object({ resultado: z.literal('Rechazada'), motivo: z.string().regex(PATRON_MOTIVO_RECHAZO, 'Selecciona un motivo.') }),
])
export type ResultadoOrdenBody = z.infer<typeof resultadoOrdenSchema>

export const recibidaIndividualSchema = z.object({
  cuentaDestino: z.string().regex(PATRON_CUENTA_DESTINO, 'Entre 5 y 20 dígitos.'),
  monto: montoTexto,
  ordenante: texto150,
  referencia: z.string().trim().regex(PATRON_REFERENCIA, 'Letras, dígitos y _ . : / - (hasta 80).'),
})
export type RecibidaIndividualBody = z.infer<typeof recibidaIndividualSchema>

export const asignarTransitoSchema = z.object({ idCuentaDestino: z.number().int().positive().max(2147483647) })
export type AsignarTransitoBody = z.infer<typeof asignarTransitoSchema>

/** Caracteres de control C0 (U+0000–U+001F), DEL y C1 (U+007F–U+009F): el backend solo admite texto imprimible */
export function tieneCaracterDeControl(texto: string): boolean {
  for (const caracter of texto) {
    const codigo = caracter.codePointAt(0) ?? 0
    if (codigo <= 0x1f || (codigo >= 0x7f && codigo <= 0x9f)) return true
  }
  return false
}

export const devolverTransitoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, 'Obligatorio.')
    .max(250, 'Máximo 250 caracteres.')
    .refine((v) => !tieneCaracterDeControl(v), 'Usa solo texto imprimible.'),
  referencia: z.string().trim().regex(PATRON_REFERENCIA, 'Letras, dígitos y _ . : / - (hasta 80).'),
})
export type DevolverTransitoBody = z.infer<typeof devolverTransitoSchema>
