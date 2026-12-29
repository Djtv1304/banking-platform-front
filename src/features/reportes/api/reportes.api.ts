import { recibirArchivo } from '@/shared/api/exportacion'
import { ApiError, apiClient } from '@/shared/api'
import {
  catalogoReportesSchema,
  paginaEjecucionesSchema,
  REPORTES_ENDPOINTS,
  vistaReporteSchema,
  type EntradaEjecuciones,
  type EntradaExportacion,
  type EntradaVista,
  type FormatoExportacion,
} from '@/features/reportes/api/reportes.contract'

const MIME_POR_FORMATO: Record<FormatoExportacion, string> = {
  CSV: 'text/csv',
  PDF: 'application/pdf',
}

const CONTENT_DISPOSITION_ATTACHMENT = /^attachment;\s*filename=(?:"([A-Za-z0-9._-]+)"|([A-Za-z0-9._-]+))(?:\s*;.*)?$/i

function extraerNombreAttachment(header: unknown): string | null {
  const texto = String(header ?? '').trim()
  const coincidencia = CONTENT_DISPOSITION_ATTACHMENT.exec(texto)
  const nombre = coincidencia?.[1] ?? coincidencia?.[2] ?? ''
  if (!nombre || nombre.includes('..')) return null
  return nombre
}

/** GET /api/v1/reportes — reportes activos autorizados para el usuario autenticado. */
export async function listarReportes(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(REPORTES_ENDPOINTS.listar, { signal })
  return catalogoReportesSchema.parse(data)
}

/** GET /api/v1/reportes/ejecuciones — historial; ADMIN y AUDITOR ven todas, el resto las suyas. */
export async function listarEjecuciones({ codigo, desde, hasta, page, pageSize }: EntradaEjecuciones, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(REPORTES_ENDPOINTS.ejecuciones, {
    params: { codigo: codigo || undefined, desde: desde || undefined, hasta: hasta || undefined, page, pageSize },
    signal,
  })
  return paginaEjecucionesSchema.parse(data)
}

/** POST /api/v1/reportes/{codigo}/vista — filtros siempre en el body, nunca en la URL. */
export async function obtenerVistaReporte({ codigo, filtros, page, pageSize }: EntradaVista, signal?: AbortSignal) {
  const { data } = await apiClient.post<unknown>(
    REPORTES_ENDPOINTS.vista(codigo),
    { filtros, page, pageSize },
    { signal },
  )
  return vistaReporteSchema.parse(data)
}

/** POST /api/v1/reportes/{codigo}/exportacion?formato=CSV|PDF — filtros en body; valida nombre y tipo antes de guardar. */
export async function exportarReporte({ codigo, formato, filtros }: EntradaExportacion, signal?: AbortSignal) {
  const { data, headers, status } = await recibirArchivo(apiClient.post<Blob>(
    REPORTES_ENDPOINTS.exportacion(codigo),
    { filtros },
    { params: { formato }, responseType: 'blob', signal },
  ), signal)
  const nombre = extraerNombreAttachment(headers?.['content-disposition'])
  const tipoRecibido = (data instanceof Blob ? data.type : '') || String(headers?.['content-type'] ?? '')
  const mime = tipoRecibido.split(';')[0]?.trim().toLowerCase()

  if (!(data instanceof Blob) || mime !== MIME_POR_FORMATO[formato] || !nombre) {
    throw new ApiError('No pudimos validar el archivo exportado.', status, 'RESPUESTA_REPORTE_INVALIDA')
  }

  const url = URL.createObjectURL(data)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.rel = 'noopener'
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)

  return { nombre, tipo: mime }
}
