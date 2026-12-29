import { ApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'

export function mensajeErrorArchivo(error: unknown, t: (mensaje: Message) => string) {
  if (error instanceof ApiError) {
    // La ficha ya cargó: el servidor responde así cuando el cliente se registró en otra agencia
    if (error.status === 404 && error.code === 'CLIENTE_NO_ENCONTRADO') {
      return t('Los archivos solo se consultan desde la agencia de registro del cliente. Tu agencia actual no tiene acceso.')
    }
    if (error.status === 503 && ['http_503', 'ALMACENAMIENTO_NO_DISPONIBLE'].includes(error.code)) {
      return t('No se pudo abrir el archivo en este momento. Inténtalo más tarde.')
    }
    if (error.status === 409 && error.code === 'http_409') return t('El archivo no está disponible para consulta.')
    if (error.status === 403 && error.code === 'http_403') return t('No tienes permiso para abrir este archivo.')
    if (error.code === 'respuesta_invalida') return t('No pudimos leer la respuesta del archivo.')
    return error.message
  }
  return t('Ocurrió un error con los archivos. Inténtalo nuevamente.')
}

export function nombreEstadoAnalisis(estado: string, t: (mensaje: Message) => string) {
  switch (estado) {
    case 'Pendiente': return t('Pendiente')
    case 'Rechazado': return t('Rechazado')
    default: return estado
  }
}
