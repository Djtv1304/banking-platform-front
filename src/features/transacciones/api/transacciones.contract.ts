import { z } from 'zod'

/*
 * Contrato vigente (Backend/app/modules/transacciones, develop):
 * - TRX-01 GET /transacciones?desde&hasta[&idAgencia&tipoTransaccion&estado&idCanal&idCuenta&page&pageSize&sort]
 *   → { items, page, pageSize, total }. `desde` y `hasta` (YYYY-MM-DD) son obligatorios: sin ellos, 400.
 *   El SUPERVISOR solo ve su agencia (otra → 403 SIN_ACCESO_AGENCIA). Sin `idAgencia`, el ADMIN ve todas y los
 *   demás roles, la agencia elegida en la sesión. Un parámetro que no está en la lista → 400.
 * - TRX-02 GET /transacciones/{idTransaccion} → la transacción con su detalle ampliado (E7-12, transacciones/detalle.py):
 *   movimientos de cuenta y de caja, comisiones con su impuesto, asientos, persona en ventanilla (documento enmascarado),
 *   aprobación, el reverso que la anuló e impresiones del comprobante. Sin saldos. Fuera del alcance → 404.
 * Roles de los dos: SUPERVISOR, AUDITOR, CONTADOR y ADMIN. El dinero llega como number JSON.
 * - TRX-03 POST /transacciones/{idTransaccion}/reverso { motivo } → 201 con la transacción espejo. Solo SUPERVISOR,
 *   distinto de quien la registró (409 AUTORREVERSO_NO_PERMITIDO) y con la jornada de la operación abierta y sin cuadre
 *   (409 JORNADA_CERRADA o JORNADA_EN_CUADRE). Ya reversada → 409 TRANSACCION_YA_REVERSADA.
 *   La rama feat/e7-08-reverso-transacciones (Eli, sin mergear) lo cambia a 202 { idSolicitud, estado: 'Pendiente' }:
 *   lo piden CAJERO o SUPERVISOR y otra persona lo aprueba en la cola E0-08. El motivo baja a 300 caracteres y las
 *   operaciones en efectivo exigen `desglose` (409 DESGLOSE_REVERSO_INVALIDO). El front acepta las dos respuestas.
 * Los rechazos sin cuenta (la cuenta pedida no existía) vienen en la misma lista con `idRechazoSinCuenta`.
 */

const BASE = '/api/v1'

export const TRANSACCIONES_ENDPOINTS = {
  lista: `${BASE}/transacciones`,
  detalle: (idTransaccion: number) => `${BASE}/transacciones/${idTransaccion}`,
  reverso: (idTransaccion: number) => `${BASE}/transacciones/${idTransaccion}/reverso`,
} as const

export const TRANSACCIONES_ROLES = ['SUPERVISOR', 'AUDITOR', 'CONTADOR', 'ADMIN'] as const
export const REVERSO_ROLES = ['SUPERVISOR'] as const

/** develop admite 500 caracteres y la rama de E7-08, 300 (Transaccion.MotivoReverso): se usa el menor */
export const MOTIVO_REVERSO_MAX = 300
export const reversoSchema = z.object({ motivo: z.string().trim().min(1).max(MOTIVO_REVERSO_MAX) })
export type ReversoBody = z.infer<typeof reversoSchema>

/** 202 de la rama de E7-08: el reverso queda pendiente de aprobación */
export const reversoSolicitadoSchema = z.object({ idSolicitud: z.number(), estado: z.literal('Pendiente') })

/** Valores de `Transacciones.TipoTransaccion` que hoy registra el backend */
export const TIPOS_TRANSACCION = [
  'Deposito',
  'Retiro',
  'Transferencia_Enviada',
  'Transferencia_Recibida',
  'Desembolso_Credito',
  'Pago_Credito',
  'Pago_Tarjeta',
  'Aporte_Certificado',
  'Redencion_Certificado',
  'Pago_Interes',
  'Cobro_Comision',
  'Comision',
  'Consulta',
  'Reverso',
] as const

export const ESTADOS_TRANSACCION = ['Completada', 'Rechazada', 'Reversada'] as const

/** Campos que admite `sort` (repo.ORDEN) */
export const CAMPOS_ORDEN = ['fechaHoraSistema', 'monto', 'idTransaccion'] as const
export type CampoOrden = (typeof CAMPOS_ORDEN)[number]

const texto = z.string().nullable().optional()
const entero = z.number().nullable().optional()

export const transaccionSchema = z.object({
  idTransaccion: z.number(),
  numeroComprobante: texto,
  registroUnico: texto,
  tipoOperacion: texto,
  tipoTransaccion: texto,
  idCuenta: entero,
  idCuentaDestino: entero,
  idTarjeta: entero,
  idCanal: entero,
  idTerminal: entero,
  idAgencia: texto,
  idJornadaCaja: entero,
  idTransaccionRelacionada: entero,
  monto: entero,
  codigoRespuesta: texto,
  estado: texto,
  idFechaContable: entero,
  fechaHoraSistema: texto,
  creadoPor: entero,
})

export const rechazoSinCuentaSchema = z.object({
  idRechazoSinCuenta: z.number(),
  cuentaSolicitada: z.number(),
  tipoTransaccion: z.string(),
  idCanal: entero,
  idAgencia: z.string(),
  idJornadaCaja: z.number(),
  monto: z.number(),
  codigoRespuesta: z.string(),
  estado: z.string(),
  fechaHoraSistema: z.string(),
  creadoPor: z.number(),
})

export const paginaTransaccionesSchema = z.object({
  // Se distinguen por la clave: el rechazo trae `idRechazoSinCuenta` y la transacción, `idTransaccion`
  items: z.array(z.union([rechazoSinCuentaSchema, transaccionSchema])),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
})

// E7-12 · Las listas pueden venir vacías; los bloques opcionales llegan como null cuando no aplican
const movimientoCuentaSchema = z.object({
  idMovimiento: z.number(),
  idCuenta: z.number(),
  /** 'D' débito, 'C' crédito */
  tipoMovimiento: z.string(),
  /** 'Origen' o 'Destino' */
  rolCuenta: texto,
  monto: z.number(),
})

const movimientoCajaSchema = z.object({
  idMovimientoCaja: z.number(),
  idJornadaCaja: z.number(),
  codigoTipoMovimiento: z.string(),
  /** 'I' ingreso, 'E' egreso */
  naturaleza: z.string(),
  monto: z.number(),
})

const impuestoSchema = z.object({
  /** GRAVADA, EXENTA o NO_SUJETA */
  tratamiento: z.string(),
  baseImponible: z.number(),
  porcentaje: entero,
  monto: z.number(),
})

const comisionSchema = z.object({
  idComision: z.number(),
  /** Total cobrado, con el impuesto si se aplicó */
  montoAplicado: z.number(),
  impuesto: impuestoSchema.nullable().optional(),
  exonerada: z.boolean(),
  motivoExoneracion: texto,
  idTransaccionCobro: entero,
})

const asientoSchema = z.object({
  idAsientoContable: z.number(),
  numeroAsiento: z.string(),
  fechaAsiento: z.string(),
  estado: z.string(),
  total: z.number(),
})

const personaSchema = z.object({
  /** Titular, Autorizado o Tercero */
  rol: z.string(),
  nombre: texto,
  tipoDocumento: texto,
  documentoEnmascarado: texto,
  documentoVerificado: z.boolean(),
  declaraOrigenFondos: z.boolean(),
})

const aprobacionSchema = z.object({
  idSolicitud: z.number(),
  estado: texto,
  solicitante: texto,
  aprobador: texto,
})

/** La transacción que reversó a esta */
const reversoRecibidoSchema = z.object({
  idTransaccion: z.number(),
  numeroComprobante: texto,
  estado: z.string(),
  fechaHoraSistema: z.string(),
  motivo: texto,
})

export const transaccionDetalleSchema = transaccionSchema.extend({
  /** Solo si esta transacción es un reverso */
  motivoReverso: texto,
  movimientosCuenta: z.array(movimientoCuentaSchema).default([]),
  movimientosCaja: z.array(movimientoCajaSchema).default([]),
  comisiones: z.array(comisionSchema).default([]),
  asientos: z.array(asientoSchema).default([]),
  persona: personaSchema.nullable().optional(),
  aprobacion: aprobacionSchema.nullable().optional(),
  reverso: reversoRecibidoSchema.nullable().optional(),
  /** null si la base todavía no registra impresiones */
  impresiones: z.object({ total: z.number(), reimpresiones: z.number() }).nullable().optional(),
})

export type Transaccion = z.infer<typeof transaccionSchema>
export type TransaccionDetalle = z.infer<typeof transaccionDetalleSchema>
export type ComisionTransaccion = TransaccionDetalle['comisiones'][number]
export type PersonaTransaccion = NonNullable<TransaccionDetalle['persona']>
export type RechazoSinCuenta = z.infer<typeof rechazoSinCuentaSchema>
export type ItemTransaccion = Transaccion | RechazoSinCuenta
export type PaginaTransacciones = z.infer<typeof paginaTransaccionesSchema>
