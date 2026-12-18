import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

export const CAUSAS_LIQUIDACION = {
  RetiroVoluntario: 'Retiro voluntario',
  Exclusion: 'Exclusión',
  Fallecimiento: 'Fallecimiento',
  PerdidaPersonalidad: 'Pérdida de personalidad jurídica',
} as const

export type CausaLiquidacion = keyof typeof CAUSAS_LIQUIDACION
const causa = z.enum(Object.keys(CAUSAS_LIQUIDACION) as CausaLiquidacion[])
const monto = z.string().regex(/^\d+(\.\d+)?$/)

const resumen = z.object({
  estado: z.string(),
  saldoAportes: monto,
  bloqueosRedencion: z.array(z.object({ codigo: z.string(), detalle: z.string() })).default([]),
  minimoPrimerAporte: monto,
  topeIndividual: monto.nullable(),
  montoAdicionalPermitido: monto.nullable(),
  topeAnualConsumido: monto,
  liquidacion: z.object({
    causa,
    montoAportes: monto,
    montoDeudas: monto,
    montoNeto: monto,
    montoPagado: monto,
    montoAutorizado: monto,
    montoEnCola: monto,
    fechaAprobacion: z.iso.date(),
    requiereCompensacion: z.boolean(),
  }).nullable(),
})

const solicitud = z.object({ idSolicitud: z.number().int().positive() })
const pago = z.object({ monto, numeroComprobante: z.string() })

function validar<T extends z.ZodType>(schema: T, data: unknown, status: number): z.infer<T> {
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new ApiError('No se pudo leer la respuesta de certificados.', status, 'respuesta_invalida')
  return parsed.data
}

const ruta = (cuenta: number) => `/api/v1/cuentas/${cuenta}/liquidacion-aportes`

export async function consultarCertificados(cuenta: number) {
  const { data, status } = await apiClient.get<unknown>(ruta(cuenta))
  return validar(resumen, data, status)
}

export async function solicitarLiquidacion(cuenta: number, motivo: CausaLiquidacion) {
  const { data, status } = await apiClient.post<unknown>(ruta(cuenta), { causa: motivo })
  return validar(solicitud, data, status)
}

export async function pagarRedencionEnAhorro(cuenta: number, idCuentaDestino: number, clave: string) {
  const { data, status } = await apiClient.post<unknown>(`${ruta(cuenta)}/pago-ahorro`, { idCuentaDestino }, {
    headers: { 'Idempotency-Key': clave },
  })
  return validar(pago, data, status)
}
