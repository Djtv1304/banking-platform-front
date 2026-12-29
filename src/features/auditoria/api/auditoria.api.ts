import { recibirArchivo } from '@/shared/api/exportacion'
import { ApiError, apiClient } from '@/shared/api'
import { descargarCsv } from '@/shared/lib'
import {
  detalleEventoSchema,
  opcionesFiltrosSchema,
  paginaEventosSchema,
  paginaUsuariosSchema,
  paginaVerificacionesSchema,
  tiposEventoSchema,
  verificacionSchema,
  type ConsultaOpciones,
  type FiltrosBusqueda,
  type FiltrosExportacion,
} from '@/features/auditoria/api/auditoria.contract'

const BASE = '/api/v1/auditoria'

/** POST /eventos/busqueda — filtros siempre en el body (ASVS 14.2.1) */
export async function buscarEventos(filtros: FiltrosBusqueda) {
  const { data } = await apiClient.post(`${BASE}/eventos/busqueda`, filtros)
  return paginaEventosSchema.parse(data)
}

/** GET /eventos/{idEvento} — detalle con cambios, aprobación y relacionados */
export async function obtenerEvento(idEvento: number) {
  const { data } = await apiClient.get(`${BASE}/eventos/${idEvento}`)
  const evento = detalleEventoSchema.parse(data)
  if (evento.id !== idEvento) throw new ApiError('La respuesta corresponde a otro evento.', 200, 'RESPUESTA_AUDITORIA_INVALIDA')
  return evento
}

/** GET /tipos-evento — alimenta los selects de módulo y tipo de evento */
export async function obtenerTiposEvento() {
  const { data } = await apiClient.get(`${BASE}/tipos-evento`)
  return tiposEventoSchema.parse(data)
}

/** POST /eventos/opciones — valores presentes en el rango, para las listas de filtros */
export async function obtenerOpcionesFiltros(consulta: ConsultaOpciones) {
  const { data } = await apiClient.post(`${BASE}/eventos/opciones`, consulta)
  return opcionesFiltrosSchema.parse(data)
}

/** GET /objetivos/{tipo}/{id}/eventos — historial de un objetivo concreto */
export async function obtenerEventosObjetivo(tipo: string, id: string | number, page: number, pageSize: number) {
  const { data } = await apiClient.get(
    `${BASE}/objetivos/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}/eventos`,
    { params: { page, pageSize } },
  )
  return paginaEventosSchema.parse(data)
}

/** POST /eventos/exportacion — descarga CSV o PDF */
export async function exportarEventos(filtros: FiltrosExportacion, signal?: AbortSignal) {
  if (filtros.formato === 'csv') {
    const { data, headers, status } = await recibirArchivo(apiClient.post<string>(`${BASE}/eventos/exportacion`, filtros, {
      responseType: 'text',
    }), signal)
    if (!String(headers?.['content-type']).startsWith('text/csv') || typeof data !== 'string') throw new ApiError('', status, 'respuesta_invalida')
    descargarCsv(`auditoria-${filtros.desde}-${filtros.hasta}.csv`, data)
    return
  }
  // PDF
  const { data, status } = await recibirArchivo(apiClient.post<Blob>(`${BASE}/eventos/exportacion`, filtros, {
    responseType: 'blob',
  }), signal)
  if (data.type !== 'application/pdf') {
    throw new ApiError('La respuesta no contiene el archivo PDF.', status, 'RESPUESTA_AUDITORIA_INVALIDA')
  }
  const url = URL.createObjectURL(data)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `auditoria-${filtros.desde}-${filtros.hasta}.pdf`
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** E8-02 · POST /verificaciones — el rango va en el cuerpo; 201 con Integra o Rota */
export async function verificarIntegridad(desde: string, hasta: string) {
  const { data } = await apiClient.post(`${BASE}/verificaciones`, { desde, hasta })
  return verificacionSchema.parse(data)
}

/** E8-02 · GET /verificaciones — nocturnas y manuales, de la más reciente a la más antigua */
export async function listarVerificaciones(page: number, pageSize: number) {
  const { data } = await apiClient.get(`${BASE}/verificaciones`, { params: { page, pageSize } })
  return paginaVerificacionesSchema.parse(data)
}

/** POST /usuarios/busqueda — el texto (nombre, correo o documento) va en el cuerpo, nunca en la URL */
export async function buscarUsuarios(q: string, signal?: AbortSignal) {
  const { data } = await apiClient.post(`${BASE}/usuarios/busqueda`, { q, page: 1, pageSize: 10 }, { signal })
  return paginaUsuariosSchema.parse(data)
}
