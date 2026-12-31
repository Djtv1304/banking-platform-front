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

/** GOB-I02 · Libro de certificados de la cuenta, del más reciente al más antiguo */
const libro = z.array(z.object({
  idCertificado: z.number().int().positive(),
  numero: z.string(),
  motivo: z.string(),
  monto,
  fechaEmision: z.iso.date(),
  estado: z.enum(['VIGENTE', 'ANULADO', 'REDIMIDO']),
  movimientos: z.array(z.object({ tipo: z.enum(['EMISION', 'ANULACION', 'REDENCION']), motivo: z.string().nullable(), fechaUtc: z.string() })),
}))

export type CertificadoAportacion = z.infer<typeof libro>[number]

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

const rutaLibro = (cuenta: number) => `/api/v1/cuentas/${cuenta}/certificados-aportacion`

export async function listarCertificados(cuenta: number) {
  const { data, status } = await apiClient.get<unknown>(rutaLibro(cuenta))
  return validar(libro, data, status)
}

/** Copia en PDF. Cada una lleva su propio código de verificación, por eso es un POST */
export async function emitirCopiaCertificado(cuenta: number, certificado: number) {
  const { data, status } = await apiClient.post<Blob>(`${rutaLibro(cuenta)}/${certificado}/copias`, undefined, { responseType: 'blob' })
  if (!(data instanceof Blob) || data.type.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
    throw new ApiError('La respuesta no contiene el certificado.', status, 'respuesta_invalida')
  }
  return data
}
