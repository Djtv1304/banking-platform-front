import type { TonoInsignia } from '@/shared/ui'
import type { PendienteFinDeDia, PuntoFinDeDia } from '@/features/caja/api/caja.contract'

const TIPOS_PENDIENTE: Record<string, string> = {
  JORNADA: 'Jornada',
  SOLICITUD_DOTACION: 'Solicitud de dotación',
  BOVEDA: 'Bóveda',
  SOLICITUD_BOVEDA: 'Solicitud de bóveda',
  SOLICITUD_APROBACION: 'Solicitud de aprobación',
}

const legible = (codigo: string) => {
  const texto = codigo.replaceAll('_', ' ').toLowerCase()
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** «Jornada 12», «Solicitud de dotación 7»… */
export const textoPendiente = ({ tipo, id }: PendienteFinDeDia) => `${TIPOS_PENDIENTE[tipo] ?? legible(tipo)} ${id}`

/** Qué pantallas puede abrir el rol; la página lo calcula con los roles de cada módulo */
export interface AccesoPendientes {
  /** Las bandejas del supervisor solo listan la agencia de la sesión */
  bandejaCierres: boolean
  bandejaDotaciones: boolean
  bovedas: boolean
  solicitudesBoveda: boolean
  aprobaciones: boolean
}

/** Pantalla del front donde se resuelve un pendiente, o `null` si no hay una que el rol pueda abrir */
export function rutaPendiente({ tipo, id }: PendienteFinDeDia, acceso: AccesoPendientes): string | null {
  switch (tipo) {
    case 'JORNADA':
      return acceso.bandejaCierres ? '/caja/cierres' : null
    case 'SOLICITUD_DOTACION':
      return acceso.bandejaDotaciones ? '/caja/dotaciones' : null
    case 'BOVEDA':
      return acceso.bovedas ? `/bovedas/${id}` : null
    case 'SOLICITUD_BOVEDA':
      return acceso.solicitudesBoveda ? `/bovedas/solicitudes/${id}` : null
    case 'SOLICITUD_APROBACION':
      return acceso.aprobaciones ? `/aprobaciones/${id}` : null
    default:
      return null
  }
}

const ESTADOS_PUNTO: Record<PuntoFinDeDia['estado'], { texto: string; tono: TonoInsignia }> = {
  OK: { texto: 'Cumplido', tono: 'exito' },
  FALLIDO: { texto: 'Pendiente', tono: 'peligro' },
  NO_DISPONIBLE: { texto: 'Sin verificar', tono: 'neutro' },
}

export const estadoPunto = (estado: PuntoFinDeDia['estado']) => ESTADOS_PUNTO[estado]

/** Encabezado del resultado: el día ya cerrado manda sobre «listo» */
export function resumenFinDeDia({ diaCerrado, listo, puntos }: { diaCerrado: boolean; listo: boolean; puntos: readonly PuntoFinDeDia[] }) {
  if (diaCerrado) return { texto: 'Día cerrado', tono: 'info' as TonoInsignia }
  if (listo) return { texto: 'Lista para cerrar el día', tono: 'exito' as TonoInsignia }
  const fallidos = puntos.filter((punto) => punto.estado === 'FALLIDO').length
  return { texto: fallidos === 1 ? 'Falta 1 punto' : `Faltan ${fallidos} puntos`, tono: 'advertencia' as TonoInsignia }
}

const ISO_DIA = /^\d{4}-\d{2}-\d{2}$/

/** La fecha que se consulta: vacía es el día en curso; `null` mientras el borrador no es una fecha completa */
export const fechaConsulta = (borrador: string): string | null => (borrador === '' || ISO_DIA.test(borrador) ? borrador : null)

/** El día contable viene sin hora: se formatea en UTC para que no se corra un día */
const DIA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone: 'UTC' })

/** «9 de diciembre de 2026»; si no es una fecha válida se muestra tal cual */
export function formatearDia(iso: string) {
  const fecha = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(fecha.getTime()) ? iso : DIA.format(fecha)
}

/** Cuántos pendientes no vinieron en la lista (el backend manda hasta 50) */
export const pendientesOcultos = ({ cantidad, pendientes }: Pick<PuntoFinDeDia, 'cantidad' | 'pendientes'>) =>
  Math.max(0, (cantidad ?? 0) - pendientes.length)
