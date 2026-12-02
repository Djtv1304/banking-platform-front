import { ApiError, apiClient } from '@/shared/api'
import {
  FERIADOS_ENDPOINTS,
  feriadoSchema,
  feriadosSchema,
  type FeriadoEntrada,
  type FeriadoParche,
} from '@/features/contabilidad/api/feriados.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

function validar<T>(schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false } }, data: unknown, status: number) {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

export async function listarFeriados(anio: number) {
  const { data, status } = await apiClient.get<unknown>(FERIADOS_ENDPOINTS.lista, { params: { anio } })
  return validar(feriadosSchema, data, status)
}

export async function crearFeriado(body: FeriadoEntrada) {
  const { data, status } = await apiClient.post<unknown>(FERIADOS_ENDPOINTS.lista, body)
  return validar(feriadoSchema, data, status)
}

export async function editarFeriado(id: number, parche: FeriadoParche) {
  const { data, status } = await apiClient.patch<unknown>(FERIADOS_ENDPOINTS.feriado(id), parche)
  return validar(feriadoSchema, data, status)
}

export async function eliminarFeriado(id: number) {
  await apiClient.delete(FERIADOS_ENDPOINTS.feriado(id))
}
