import { recibirArchivo } from '@/shared/api/exportacion'
import { ApiError, apiClient } from '@/shared/api'
import { descargarArchivo } from '@/shared/lib'
import {
  balanceComprobacionSchema,
  LIBROS_ENDPOINTS,
  mayorCuentaSchema,
  type FormatoLibro,
} from '@/features/contabilidad/api/libros.contract'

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

const MIME_LIBRO: Record<FormatoLibro, string> = { csv: 'text/csv', pdf: 'application/pdf' }

/** El backend responde 400 PARAMETRO_INVALIDO si la exportación trae parámetros de la consulta paginada */
const DE_PAGINACION = new Set(['page', 'pageSize', 'sort'])
const sinPaginacion = (params: Record<string, string>) =>
  Object.fromEntries(Object.entries(params).filter(([nombre]) => !DE_PAGINACION.has(nombre)))

async function descargarLibro(url: string, params: Record<string, string>, formato: FormatoLibro, nombre: string, signal?: AbortSignal) {
  const { data, status, headers } = await recibirArchivo(apiClient.get<Blob>(url, {
    params: { ...sinPaginacion(params), formato },
    responseType: 'blob',
  }), signal)
  const tipo = (data instanceof Blob && data.type) || String(headers?.['content-type'] ?? '')
  if (!(data instanceof Blob) || tipo.split(';')[0].trim().toLowerCase() !== MIME_LIBRO[formato]) {
    throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  }
  descargarArchivo(`${nombre}_${params.fechaDesde}_${params.fechaHasta}.${formato}`, data)
}

/** #455 · CON04Exportar · Libro diario con los filtros de la consulta (sólo contabilizados y reversados) */
export const exportarDiario = (params: Record<string, string>, formato: FormatoLibro, signal?: AbortSignal) =>
  descargarLibro(LIBROS_ENDPOINTS.diarioExport, params, formato, 'libro-diario', signal)

/** #455 · CON08MayorExportar · Libro mayor de la cuenta en el rango y la agencia de la consulta */
export const exportarMayor = (cuenta: { idCuentaContable: number; codigoCuenta: string }, params: Record<string, string>, formato: FormatoLibro, signal?: AbortSignal) =>
  descargarLibro(LIBROS_ENDPOINTS.mayorExport(cuenta.idCuentaContable), params, formato, `libro-mayor-${cuenta.codigoCuenta}`, signal)
