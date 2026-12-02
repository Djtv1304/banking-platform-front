import { ApiError, apiClient } from '@/shared/api'
import { balanceComprobacionSchema, LIBROS_ENDPOINTS, mayorCuentaSchema } from '@/features/contabilidad/api/libros.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

/** CON08Mayor · Libro mayor de una cuenta en un rango; `params` ya trae fechas, agencia y página */
export async function getMayorCuenta(idCuentaContable: number, params: Record<string, string>) {
  const { data, status } = await apiClient.get<unknown>(LIBROS_ENDPOINTS.mayor(idCuentaContable), { params })
  const result = mayorCuentaSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

/** CON09Balance · Balance de comprobación en un rango, a un nivel y para una agencia (o todas) */
export async function getBalanceComprobacion(params: Record<string, string>) {
  const { data, status } = await apiClient.get<unknown>(LIBROS_ENDPOINTS.balance, { params })
  const result = balanceComprobacionSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}
