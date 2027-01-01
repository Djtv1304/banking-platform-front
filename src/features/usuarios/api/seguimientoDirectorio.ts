import { obtenerBandeja, obtenerSolicitud } from '@/features/aprobaciones/api/aprobaciones.api'
import type { Solicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { ApiError } from '@/shared/api'

export type Seguimiento = Pick<Solicitud, 'idSolicitud' | 'estado' | 'idObjetivo'>

function propia(s: Solicitud, sujeto: string) {
  return s.codigoTransaccion === 'SEG-DIRECTORIO' && s.tipoObjetivo === 'Directorio'
    && s.solicitante.sujeto === sujeto && s.idAgencia === null
}

export function enCurso(s: Seguimiento) {
  return s.estado === 'Pendiente' || s.estado === 'Aprobada'
}

export async function solicitudesPropias(sujeto: string, signal: AbortSignal) {
  const filas = new Map<number, Seguimiento>()
  for (let page = 1; ; page++) {
    const bandeja = await obtenerBandeja('mias', page, undefined, signal, 100)
    signal.throwIfAborted()
    if (bandeja.page !== page) throw new ApiError('', 200, 'RESPUESTA_APROBACION_INVALIDA')
    for (const s of bandeja.items) {
      if (propia(s, sujeto)) {
        const { idSolicitud, idObjetivo, estado } = s
        filas.set(idSolicitud, { idSolicitud, idObjetivo, estado })
      }
    }
    if (!bandeja.items.length || page * bandeja.pageSize >= bandeja.total) break
  }
  return [...filas.values()].sort((a, b) => b.idSolicitud - a.idSolicitud)
}

export async function accionEjecutada(s: Seguimiento, sujeto: string, signal: AbortSignal) {
  const detalle = await obtenerSolicitud(s.idSolicitud, signal)
  signal.throwIfAborted()
  if (!propia(detalle, sujeto) || detalle.idSolicitud !== s.idSolicitud || detalle.idObjetivo !== s.idObjetivo
    || detalle.estado !== 'Ejecutada') throw new ApiError('', 409, 'SOLICITUD_DESACTUALIZADA')
  const accion = detalle.despues.accion
  if (accion !== 'Alta' && accion !== 'Cambio' && accion !== 'Baja') throw new ApiError('', 200, 'RESPUESTA_APROBACION_INVALIDA')
  return accion
}

// El objetivo de un alta es el identificador opaco del correo normalizado del contrato de directorio.
export async function objetivoAlta(email: string) {
  const bytes = new TextEncoder().encode(email.toLowerCase())
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}
