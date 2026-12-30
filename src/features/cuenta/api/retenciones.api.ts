import { z } from 'zod'
import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'

const tiposRetencion = ['OrdenJudicial', 'GarantiaCredito', 'Administrativa'] as const
export const RETENCIONES_TIPO = {
  OrdenJudicial: 'Orden judicial',
  GarantiaCredito: 'Garantía de crédito',
  Administrativa: 'Administrativa',
} as const

export type TipoRetencion = typeof tiposRetencion[number]
const importe = z.string().regex(/^\d+(?:\.\d{1,2})?$/)
const esquemaRetencion = z.object({
  idRetencion: z.number().int().positive(),
  tipoRetencion: z.enum(tiposRetencion),
  monto: importe,
  montoSolicitado: importe,
  montoPagado: importe,
  remanente: importe,
  pendienteOrden: importe,
  motivo: z.string(),
  documentoReferencia: z.string(),
  origen: z.enum(['Manual', 'Modulo']),
  fechaInicio: z.string(),
  fechaFin: z.string().nullable(),
  estado: z.enum(['Pendiente', 'Activa', 'Liberada', 'Ejecutada', 'Rechazada', 'Cancelada']),
  idSolicitud: z.number().int().positive().nullable(),
  motivoLiberacion: z.string().nullable(),
})
const ruta = (cuenta: number) => `/api/v1/cuentas/${cuenta}/retenciones`

export async function consultarRetenciones(cuenta: number) {
  const { data } = await apiClient.get<unknown>(ruta(cuenta))
  return esquemaRetencion.array().parse(data)
}

export async function consultarTiposRetencion() {
  const { data } = await apiClient.get<unknown>('/api/v1/catalogos/tipos-retencion')
  return z.array(z.object({ codigo: z.enum(tiposRetencion), nombre: z.string() })).parse(data)
}

export async function solicitarRetencion(cuenta: number, body: {
  tipoRetencion: TipoRetencion
  monto: string
  motivo: string
  documentoReferencia: string
  fechaFin: string | null
}) {
  const { data, status } = await apiClient.post<unknown>(ruta(cuenta), body)
  return confirmarSolicitud(status, data)
}

export async function solicitarLiberacion(cuenta: number, id: number, motivo: string, evidenciaSha256?: string) {
  const { data, status } = await apiClient.post<unknown>(`${ruta(cuenta)}/${id}/liberacion`, { motivo, evidenciaSha256 })
  return confirmarSolicitud(status, data)
}

/**
 * E7-16 · Pago interno de una retención por orden judicial (CTASolicitarEjecucionRetencion, backend #771).
 * Cumplimiento solicita con `ret-ejecutar` y otra persona resuelve `RET-EJECUTAR`
 * con `ret-ejecutar:aprobar` en el alcance de la retención.
 * Solo `medio: 'Interna'`.
 * Sin su configuración contable responde 503 sin efectos.
 */
export const PERMISO_PAGO_JUDICIAL = 'ret-ejecutar'
export const SIN_CONFIRMAR_PAGO_JUDICIAL = 'sin_confirmar'

export async function solicitarPagoJudicial(cuenta: number, id: number, datos: {
  idCuentaDestino: number; referenciaJudicial: string; monto: string; idClienteBeneficiario: number; evidenciaSha256: string
}) {
  const { data, status } = await apiClient.post<unknown>(`${ruta(cuenta)}/${id}/ejecucion`, { medio: 'Interna', ...datos })
  return confirmarSolicitud(status, data)
}

function confirmarSolicitud(status: number, data: unknown) {
  const aceptada = aceptadaSchema.safeParse(data)
  if (status !== 202 || !aceptada.success) {
    throw new ApiError('No pudimos confirmar si la solicitud quedó registrada.', status, SIN_CONFIRMAR_PAGO_JUDICIAL)
  }
  return aceptada.data
}
