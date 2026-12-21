import { ApiError, apiClient } from '@/shared/api'
import { APERTURA_ENDPOINTS, estadoAperturaSchema } from '@/features/contabilidad/api/apertura.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

export async function obtenerEstadoApertura() {
  const { data, status } = await apiClient.get<unknown>(APERTURA_ENDPOINTS.estado)
  const result = estadoAperturaSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

/** 204 sin cuerpo */
export async function confirmarInicioDesdeCero() {
  await apiClient.post(APERTURA_ENDPOINTS.confirmacion)
}
