import { leer } from '@/features/parametros/api/leer'
import {
  paginaValoresSchema,
  resultadoCargaSchema,
  SERIES_ENDPOINTS,
  serieSchema,
  VALORES_POR_PAGINA,
  type CargaValores,
  type FiltroValores,
  type SerieNueva,
} from '@/features/parametros/api/series.contract'
import { apiClient } from '@/shared/api'

/** La escritura llegó al servidor, pero su respuesta no confirma qué quedó guardado */
export const SIN_CONFIRMAR_SERIE = 'sin_confirmar'

export async function listarSeries(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(SERIES_ENDPOINTS.lista, { signal })
  return leer(serieSchema.array(), data, status)
}

export async function crearSerie({ oficial, ...serie }: SerieNueva) {
  // Solo viaja al pedirla: un servidor sin series oficiales no conoce el campo
  const { data, status } = await apiClient.post<unknown>(SERIES_ENDPOINTS.lista, { ...serie, ...(oficial && { oficial }) })
  return leer(serieSchema, data, status, SIN_CONFIRMAR_SERIE)
}

export async function consultarValores(codigo: string, filtro: FiltroValores, signal?: AbortSignal) {
  const { desde, hasta, historial, page = 1, pageSize = VALORES_POR_PAGINA } = filtro
  const params = { ...(desde && { desde }), ...(hasta && { hasta }), ...(historial && { historial }), page, pageSize }
  const { data, status } = await apiClient.get<unknown>(SERIES_ENDPOINTS.valores(codigo), { params, signal })
  return leer(paginaValoresSchema, data, status)
}

export async function cargarValores(codigo: string, carga: CargaValores) {
  const { data, status } = await apiClient.post<unknown>(SERIES_ENDPOINTS.valores(codigo), carga)
  return leer(resultadoCargaSchema, data, status, SIN_CONFIRMAR_SERIE)
}
