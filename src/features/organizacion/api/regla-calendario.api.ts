import { reglaCalendarioSchema, type ReglaCalendarioNueva } from '@/features/organizacion/api/regla-calendario.contract'
import { aceptadaSchema, apiClient, ApiError } from '@/shared/api'

const ruta = (id: number) => `/api/v1/productos/subproductos/${id}/regla-calendario`

export async function obtenerReglaCalendario(id: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ruta(id), { signal })
  const resultado = reglaCalendarioSchema.safeParse(data)
  if (!resultado.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return resultado.data
}

export async function solicitarReglaCalendario(id: number, regla: ReglaCalendarioNueva) {
  const { data, status } = await apiClient.put<unknown>(ruta(id), regla)
  const resultado = aceptadaSchema.safeParse(data)
  if (status !== 202 || !resultado.success) {
    throw new ApiError('No se recibió la confirmación de aprobación pendiente.', status, 'respuesta_invalida')
  }
  return resultado.data
}
