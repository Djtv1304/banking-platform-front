import { z } from 'zod'
import { ApiError, apiClient } from '@/shared/api'

export const relacionesLaborales = ['DEPENDIENTE', 'INDEPENDIENTE', 'EMPRESARIAL'] as const
const importe = z.string().regex(/^-?\d+\.\d{2}$/).nullable()
const schema = z.object({
  idSituacion: z.number().int(),
  idCliente: z.number().int(),
  relacionLaboral: z.enum(relacionesLaborales).nullable(),
  antiguedadLaboralMeses: z.number().int().nullable(),
  ingresoMensual: importe,
  gastoMensual: importe,
  cuotaDeudaExterna: importe,
  ingresosAnuales: importe,
  patrimonioNeto: importe,
  ingresosDeclarados: importe,
  capacidadPago: importe,
  fechaDeclaracion: z.string(),
  vigenteHasta: z.iso.date(),
  enmascarada: z.boolean(),
})
const ruta = (id: number) => `/api/v1/creditos/clientes/${id}/situacion-financiera`
export type EntradaSituacion = {
  relacionLaboral: string
  antiguedadLaboralMeses: number
  ingresoMensual: string
  gastoMensual: string
  cuotaDeudaExterna?: string
  ingresosAnuales?: string
  patrimonioNeto?: string
  ingresosDeclarados?: string
}

function leer(data: unknown, status: number) {
  const resultado = schema.safeParse(data)
  if (!resultado.success) throw new ApiError('No pudimos leer la situación financiera.', status, 'respuesta_invalida')
  return resultado.data
}

export async function consultarSituacion(id: number, signal?: AbortSignal) {
  try {
    const { data, status } = await apiClient.get<unknown>(`${ruta(id)}/vigente`, { signal })
    return leer(data, status)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.code === 'SIN_SITUACION_VIGENTE') return null
    throw error
  }
}

export async function guardarSituacion(id: number, entrada: EntradaSituacion, peticion: string) {
  const { data, status } = await apiClient.post<unknown>(ruta(id), entrada, { headers: { 'Idempotency-Key': peticion } })
  return leer(data, status)
}
