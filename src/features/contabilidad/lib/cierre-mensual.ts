import type { ApiError } from '@/shared/api'
import { MENSAJE_NO_DISPONIBLE, esNoDisponible } from '@/features/contabilidad/lib/mensajes'

export const FUNCION_CONSULTAR_CIERRE_MENSUAL = 'contabilidad.cierreMensual.consultar'
export const FUNCION_SOLICITAR_CIERRE_MENSUAL = 'contabilidad.cierreMensual.solicitar'

const MENSAJES: Record<string, string> = {
  PERIODO_NO_ENCONTRADO: 'Ese mes no está registrado en la contabilidad.',
  PERIODO_YA_CERRADO: 'Ese mes ya está cerrado.',
  PERIODO_ANTERIOR_ABIERTO: 'Primero hay que cerrar los meses anteriores.',
  PERIODO_CON_PENDIENTES: 'No se puede pedir el cierre: hay verificaciones pendientes.',
  SOLICITUD_YA_PENDIENTE: 'Ya hay una solicitud de cierre en curso para ese mes.',
  ACCESO_EXCLUSIVO_MATRIZ: 'El mes solo se cierra desde la agencia Matriz.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
}

export function mensajeErrorCierreMensual(error: ApiError, operacion: 'consulta' | 'solicitud') {
  if (esNoDisponible(error)) return MENSAJE_NO_DISPONIBLE
  if (MENSAJES[error.code]) return MENSAJES[error.code]
  if (error.status === 403) {
    return operacion === 'consulta' ? 'Tu rol no tiene acceso al cierre mensual.' : 'Tu rol no puede pedir el cierre del mes.'
  }
  return error.message
}
