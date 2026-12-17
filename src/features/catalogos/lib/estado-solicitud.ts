import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'

export function presentarEstadoSolicitud(estado: string, language: Language) {
  switch (estado) {
    case 'Pendiente': return translate(language, 'Pendiente')
    case 'Aprobada': return translate(language, 'Aprobada')
    case 'Ejecutada': return translate(language, 'Ejecutada')
    case 'Rechazada': return translate(language, 'Rechazada')
    case 'Cancelada': return translate(language, 'Cancelada')
    case 'Fallida': return translate(language, 'Fallida')
    default: return estado
  }
}
