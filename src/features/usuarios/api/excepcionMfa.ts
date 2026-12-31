import { z } from 'zod'
import { aceptadaSchema, ApiError, apiClient, toApiError } from '@/shared/api'

// SEG009 · OpenAPI 1.7.0. Solo para entornos de integración.
export const mfaDisponible = import.meta.env.VITE_SEG009_QA === 'true' || import.meta.env.VITE_SEG009_QA === '1'
export const excepcionSchema = z.strictObject({
  horas: z.number().int().min(1).max(24),
  motivo: z.string().trim().min(10).max(300),
  controles: z.string().trim().min(20).max(500),
})
export type Excepcion = z.infer<typeof excepcionSchema>

const respuesta = aceptadaSchema.extend({
  estado: aceptadaSchema.shape.estado.default('Pendiente'),
  requiereAprobacion: aceptadaSchema.shape.requiereAprobacion.default(true),
})

export const estadoExcepcionSchema = z.object({
  idSolicitud: z.number().int().positive(), desdeUtc: z.iso.datetime({ offset: true }),
  hastaUtc: z.iso.datetime({ offset: true }), controles: z.string().trim().min(20).max(500), dentroDePlazo: z.boolean(), revocadaPorCorte: z.boolean(),
}).refine(v => Date.parse(v.desdeUtc) < Date.parse(v.hastaUtc))

function ruta(id: number) {
  if (!mfaDisponible) throw new ApiError('SEG009', null, 'no_disponible')
  return '/api/v1/usuarios/' + z.number().int().positive().parse(id) + '/excepcion-mfa'
}

export async function consultarExcepcion(id: number, signal: AbortSignal) {
  try {
    const { data } = await apiClient.get<unknown>(ruta(id), { signal, headers: { 'Cache-Control': 'no-store' } })
    return estadoExcepcionSchema.parse(data)
  } catch (error) {
    const e = toApiError(error)
    if (e.status === 404 && e.code === 'EXCEPCION_NO_DISPONIBLE') return null
    throw error
  }
}

export async function solicitarExcepcion(id: number, propuesta: Excepcion) {
  const { data, status, headers } = await apiClient.post<unknown>(
    ruta(id), excepcionSchema.parse(propuesta),
  )
  const resultado = respuesta.safeParse(data)
  if (status !== 202 || !resultado.success) {
    throw new ApiError('Consulta Aprobaciones antes de repetir la solicitud.', status, 'respuesta_invalida', [], headers?.['x-request-id'])
  }
  return resultado.data
}
