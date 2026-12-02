import { ApiError, apiClient } from '@/shared/api'
import {
  CIERRE_DIARIO_ENDPOINTS,
  cierreDiarioSchema,
  cierrePendienteSchema,
} from '@/features/contabilidad/api/cierre-diario.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

export async function obtenerCierrePendiente() {
  const { data, status } = await apiClient.get<unknown>(CIERRE_DIARIO_ENDPOINTS.pendiente)
  const result = cierrePendienteSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

export async function cerrarDia(fecha: string) {
  const { data, status } = await apiClient.post<unknown>(CIERRE_DIARIO_ENDPOINTS.cerrar, { fecha })
  const result = cierreDiarioSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}
