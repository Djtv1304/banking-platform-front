import { mensajePropio, type ApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'

/** Códigos generados por el cliente de funciones y el transporte; errores ajenos quedan literales. */
export function errorAcceso(error: Pick<ApiError, 'code' | 'message'>, t: (mensaje: Message) => string) {
  switch (error.code) {
    case 'respuesta_invalida': return t('No pudimos leer el catálogo de funciones. Tu borrador se conserva.')
    case 'resultado_no_confirmado': return t('No pudimos confirmar el guardado. Verifica la configuración antes de reintentar.')
    case 'network_error': return t('No pudimos conectarnos con el servidor. Revisa tu conexión.')
    case 'unknown': return t('Ocurrió un error inesperado. Inténtalo nuevamente.')
    case 'tiempo_agotado': {
      const propio = mensajePropio({ status: null, message: error.message })
      return propio ? t(propio) : error.message
    }
    default: return error.message
  }
}
