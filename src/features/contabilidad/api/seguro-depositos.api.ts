import { ApiError, apiClient } from '@/shared/api'
import { seguroDepositosEndpoint, seguroDepositosSchema } from '@/features/contabilidad/api/seguro-depositos.contract'
import type { Mes } from '@/features/contabilidad/lib/mes-contable'

export async function obtenerSeguroDepositos(mes: Mes) {
  const { data, status } = await apiClient.get<unknown>(seguroDepositosEndpoint(mes))
  const result = seguroDepositosSchema.safeParse(data)
  if (!result.success) throw new ApiError('No pudimos leer el cálculo del seguro de depósitos. Inténtalo más tarde.', status, 'respuesta_invalida')
  return result.data
}
