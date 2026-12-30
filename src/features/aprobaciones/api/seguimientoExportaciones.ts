import { obtenerBandeja, obtenerSolicitud } from '@/features/aprobaciones/api/aprobaciones.api'
import type { Solicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { ApiError } from '@/shared/api'

export interface Alcance {
  usuario: string
  agencia: string | null
  recurso: string
}

export function vencimiento(fecha: string | null) {
  const inicio = Date.parse(fecha ?? '')
  return Number.isFinite(inicio) ? inicio + 30 * 60_000 : 0
}

function propia(s: Solicitud, alcance: Alcance) {
  return s.codigoTransaccion === 'SEG-EXPORTAR' && s.tipoObjetivo === 'Exportacion'
    && s.solicitante.sujeto === alcance.usuario && s.idAgencia === alcance.agencia
}

export async function leerExportacion(id: number, alcance: Alcance, signal: AbortSignal) {
  const s = await obtenerSolicitud(id, signal)
  signal.throwIfAborted()
  if (s.idSolicitud !== id || !propia(s, alcance)) throw new ApiError('', 403, 'SIN_PERMISO')
  const { recurso, formato } = s.despues
  if (typeof recurso !== 'string' || typeof formato !== 'string') throw new ApiError('', 200, 'RESPUESTA_APROBACION_INVALIDA')
  const filas = typeof s.despues.filas === 'number' ? s.despues.filas : undefined
  return { id, filas, recurso, formato: formato.toUpperCase(), estado: s.estado, vence: vencimiento(s.fechaResolucion) }
}

export type ExportacionRecuperada = Awaited<ReturnType<typeof leerExportacion>>

// La bandeja no incluye el recurso. Solo el detalle de cada candidata permite distinguirlo.
export async function recuperarExportaciones(alcance: Alcance, signal: AbortSignal) {
  const resultados: ExportacionRecuperada[] = []
  const vistos = new Set<number>()
  for (let page = 1; ; page++) {
    const datos = await obtenerBandeja('mias', page, undefined, signal, 100)
    signal.throwIfAborted()
    if (datos.page !== page) throw new ApiError('', 200, 'RESPUESTA_APROBACION_INVALIDA')
    for (const s of datos.items) {
      if (!propia(s, alcance) || vistos.has(s.idSolicitud)) continue
      vistos.add(s.idSolicitud)
      if (s.estado !== 'Pendiente' && s.estado !== 'Aprobada'
        && !(s.estado === 'Ejecutada' && vencimiento(s.fechaResolucion) > Date.now())) continue
      const detalle = await leerExportacion(s.idSolicitud, alcance, signal)
      if (detalle.recurso === alcance.recurso) resultados.push(detalle)
    }
    if (!datos.items.length || page * datos.pageSize >= datos.total) return resultados
  }
}
