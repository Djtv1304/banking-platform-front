import { hashPlanSchema } from '@/features/contabilidad/api/corte.contract'
import { aceptadaSchema, apiClient, ApiError } from '@/shared/api'
import {
  accesosSchema,
  bandejaSchema,
  comentarioSchema,
  detalleSchema,
  historialBusquedaSchema,
  indicadoresAprobacionSchema,
  notificacionesSchema,
  resultadoSchema,
  type Accion,
  type BandejaNombre,
  type EstadoResuelto,
  type FiltrosHistorialBusqueda,
  type SolicitudEntrada,
  type SolicitudIndicadoresAprobacion,
} from '@/features/aprobaciones/api/aprobaciones.contract'

const BASE = '/api/v1/aprobaciones'
export async function obtenerAccesos() { return accesosSchema.parse((await apiClient.get(`${BASE}/accesos`)).data) }
export async function obtenerNotificaciones() { return notificacionesSchema.parse((await apiClient.get(`${BASE}/notificaciones`)).data) }
export async function obtenerBandeja(bandeja: BandejaNombre, page: number, estado?: EstadoResuelto, signal?: AbortSignal, pageSize = 20) {
  const params = { bandeja, page, pageSize, estado }
  return bandejaSchema.parse((await apiClient.get(BASE, { params, signal })).data)
}
export async function obtenerSolicitud(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get(BASE + '/' + id, { signal })
  const solicitud = detalleSchema.parse(data)
  if (solicitud.idSolicitud !== id) throw new ApiError('La respuesta corresponde a otra solicitud.', 200, 'RESPUESTA_APROBACION_INVALIDA')
  return solicitud
}
export async function resolverSolicitud(id: number, accion: Accion, comentario: string, hashPlan?: string) {
  const aprobarCorte = accion === 'aprobar' && hashPlan !== undefined
  const cuerpo = aprobarCorte
    ? { ...comentarioSchema(accion, true).parse({ comentario }), hashPlan: hashPlanSchema.parse(hashPlan) }
    : { comentario }
  const { data, status } = await apiClient.post(BASE + '/' + id + '/' + accion, cuerpo)
  const resultado = resultadoSchema.safeParse(data)
  if (!resultado.success || resultado.data.idSolicitud !== id) {
    throw new ApiError('Consulta la solicitud para confirmar el resultado.', status, 'RESPUESTA_APROBACION_INVALIDA')
  }
  return resultado.data
}
export async function solicitarAprobacion(datos: SolicitudEntrada) {
  const respuesta = await apiClient.post(BASE, datos)
  if (respuesta.status !== 202) throw new ApiError('El servidor no confirmó una solicitud pendiente. Consulta el estado antes de repetir.', respuesta.status, 'RESPUESTA_APROBACION_INVALIDA')
  return aceptadaSchema.parse(respuesta.data)
}

/** POST /historial/busqueda — filtros siempre en el cuerpo (nunca en URL/query). */
export async function buscarHistorialAprobaciones(filtros: FiltrosHistorialBusqueda) {
  const { data } = await apiClient.post(`${BASE}/historial/busqueda`, filtros)
  return historialBusquedaSchema.parse(data)
}

/** POST /indicadores — parámetros en el cuerpo. */
export async function obtenerIndicadoresAprobaciones(datos: SolicitudIndicadoresAprobacion) {
  const { data } = await apiClient.post(`${BASE}/indicadores`, datos)
  return indicadoresAprobacionSchema.parse(data)
}
