import { z } from 'zod'

/*
 * Contrato vigente (Backend/app/modules/transacciones, develop):
 * - TRX-01 GET /transacciones?desde&hasta[&idAgencia&tipoTransaccion&estado&idCanal&idCuenta&page&pageSize&sort]
 *   → { items, page, pageSize, total }. `desde` y `hasta` (YYYY-MM-DD) son obligatorios: sin ellos, 400.
 *   El SUPERVISOR solo ve su agencia (otra → 403 SIN_ACCESO_AGENCIA). Sin `idAgencia`, el ADMIN ve todas y los
 *   demás roles, la agencia elegida en la sesión. Un parámetro que no está en la lista → 400.
 * - TRX-02 GET /transacciones/{idTransaccion} → la transacción; fuera del alcance → 404.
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
  'Pago_Credito',
  'Pago_Tarjeta',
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

export type Transaccion = z.infer<typeof transaccionSchema>
export type RechazoSinCuenta = z.infer<typeof rechazoSinCuentaSchema>
export type ItemTransaccion = Transaccion | RechazoSinCuenta
export type PaginaTransacciones = z.infer<typeof paginaTransaccionesSchema>
