import type { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'
import { CALENDARIO_ENDPOINTS, calendarioGeneradoSchema, calendarioSchema } from '@/features/contabilidad/api/calendario-anual.contract'

function validar<T>(schema: z.ZodType<T>, data: unknown, status: number) {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  return result.data
}

export async function obtenerCalendario() {
  const { data, status } = await apiClient.get<unknown>(CALENDARIO_ENDPOINTS.estado)
  return validar(calendarioSchema, data, status)
}

export async function generarCalendario(anio: number) {
  const { data, status } = await apiClient.post<unknown>(CALENDARIO_ENDPOINTS.generar(anio))
  return validar(calendarioGeneradoSchema, data, status)
}
