import { ApiError, apiClient } from '@/shared/api'
import { cierreMensualEndpoint, cierreMensualSchema } from '@/features/contabilidad/api/cierre-mensual.contract'
import { solicitudAceptadaSchema } from '@/features/contabilidad/api/cuentas-producto.contract'
import type { Mes } from '@/features/contabilidad/lib/mes-contable'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

export async function obtenerCierreMensual(mes: Mes) {
  const { data, status } = await apiClient.get<unknown>(cierreMensualEndpoint(mes))
  const result = cierreMensualSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

/** 202: el mes sigue abierto hasta que otra persona apruebe la solicitud */
export async function solicitarCierreMensual(mes: Mes) {
  const { data, status } = await apiClient.post<unknown>(cierreMensualEndpoint(mes))
  const result = solicitudAceptadaSchema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}
