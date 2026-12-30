import { z } from 'zod'
import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'

// SEG009 del borrador backend #2372. Solo para entornos de integración.
export const mfaDisponible = import.meta.env.VITE_SEG009_QA === '1'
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

export async function solicitarExcepcion(id: number, propuesta: Excepcion) {
  if (!mfaDisponible) throw new ApiError('SEG009', null, 'no_disponible')
  const usuario = z.number().int().positive().parse(id)
  const { data, status, headers } = await apiClient.post<unknown>(
    '/api/v1/usuarios/' + usuario + '/excepcion-mfa', excepcionSchema.parse(propuesta),
  )
  const resultado = respuesta.safeParse(data)
  if (status !== 202 || !resultado.success) {
    throw new ApiError('Consulta Aprobaciones antes de repetir la solicitud.', status, 'respuesta_invalida', [], headers?.['x-request-id'])
  }
  return resultado.data
}
