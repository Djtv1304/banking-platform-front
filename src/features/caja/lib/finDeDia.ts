import { isMessage, translate } from '@/shared/i18n/catalog'
import { LOCALES, type Language } from '@/shared/i18n/language-store'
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
export function textoPendiente({ tipo, id }: PendienteFinDeDia, language: Language = 'es') {
  const propio = TIPOS_PENDIENTE[tipo]
  const etiqueta = propio && isMessage(propio) ? translate(language, propio) : propio ?? legible(tipo)
  return `${etiqueta} ${id}`
}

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

export function estadoPunto(estado: PuntoFinDeDia['estado'], language: Language = 'es') {
  const valor = ESTADOS_PUNTO[estado]
  return { ...valor, texto: isMessage(valor.texto) ? translate(language, valor.texto) : valor.texto }
}

/** Encabezado del resultado: el día ya cerrado manda sobre «listo» */
export function resumenFinDeDia({ diaCerrado, listo, puntos }: { diaCerrado: boolean; listo: boolean; puntos: readonly PuntoFinDeDia[] }, language: Language = 'es') {
  if (diaCerrado) return { texto: translate(language, "Día cerrado"), tono: 'info' as TonoInsignia }
  if (listo) return { texto: translate(language, "Lista para cerrar el día"), tono: 'exito' as TonoInsignia }
  const fallidos = puntos.filter((punto) => punto.estado === 'FALLIDO').length
  return { texto: fallidos === 1 ? translate(language, "Falta 1 punto") : translate(language, "Faltan {cantidad} puntos", { cantidad: fallidos }), tono: 'advertencia' as TonoInsignia }
}

const ISO_DIA = /^\d{4}-\d{2}-\d{2}$/

/** La fecha que se consulta: vacía es el día en curso; `null` mientras el borrador no es una fecha completa */
export const fechaConsulta = (borrador: string): string | null => (borrador === '' || ISO_DIA.test(borrador) ? borrador : null)

/** El día contable viene sin hora: se formatea en UTC para que no se corra un día */
const DIA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone: 'UTC' })

/** «9 de diciembre de 2026»; si no es una fecha válida se muestra tal cual */
export function formatearDia(iso: string, language: Language = 'es') {
  const fecha = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(fecha.getTime()) ? iso : language === 'es' ? DIA.format(fecha) : new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'long', timeZone: 'UTC' }).format(fecha)
}

/** Cuántos pendientes no vinieron en la lista (el backend manda hasta 50) */
export const pendientesOcultos = ({ cantidad, pendientes }: Pick<PuntoFinDeDia, 'cantidad' | 'pendientes'>) =>
  Math.max(0, (cantidad ?? 0) - pendientes.length)
