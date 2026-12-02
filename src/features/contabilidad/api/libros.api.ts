import { ApiError, apiClient } from '@/shared/api'
import { LIBROS_ENDPOINTS, mayorCuentaSchema } from '@/features/contabilidad/api/libros.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

/** CON08Mayor · Libro mayor de una cuenta en un rango; `params` ya trae fechas, agencia y página */
export async function getMayorCuenta(idCuentaContable: number, params: Record<string, string>) {
  const { data, status } = await apiClient.get<unknown>(LIBROS_ENDPOINTS.mayor(idCuentaContable), { params })
  const result = mayorCuentaSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}
