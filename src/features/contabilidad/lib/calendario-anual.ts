import type { ApiError } from '@/shared/api'
import type { Message, MessageValues } from '@/shared/i18n/catalog'
import { MENSAJE_NO_DISPONIBLE, esNoDisponible } from '@/features/contabilidad/lib/mensajes'

type Traducir = (mensaje: Message, valores?: MessageValues) => string

export const FUNCION_GENERAR_CALENDARIO = 'contabilidad.calendario.generar'

const MENSAJES: Record<string, Message> = {
  CALENDARIO_EXISTENTE: 'El calendario de {anio} ya existe.',
  CALENDARIO_NO_CONSECUTIVO: 'Primero hay que generar el calendario del año anterior.',
  CALENDARIO_SIN_BASE: 'La cooperativa todavía no tiene calendario contable.',
  CALENDARIO_INCOMPLETO: 'El último año cargado no llega al 31 de diciembre.',
  ACCESO_EXCLUSIVO_MATRIZ: 'El calendario solo se genera desde la agencia Matriz.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
}

/** Por qué no se puede generar; sin feriados, quien no los registra debe saber a quién pedirlos */
export function motivoCalendario(codigo: string, anio: number, esPlataforma: boolean, t: Traducir) {
  if (codigo === 'FERIADOS_SIN_REGISTRAR') {
    return esPlataforma
      ? t('Registra primero los feriados nacionales de {anio}.', { anio })
      : t('Faltan los feriados nacionales de {anio}. Los registra el administrador de plataforma.', { anio })
  }
  return Object.hasOwn(MENSAJES, codigo) ? t(MENSAJES[codigo], { anio }) : null
}

export function mensajeErrorCalendario(error: ApiError, anio: number, esPlataforma: boolean, t: Traducir) {
  const propio = motivoCalendario(error.code, anio, esPlataforma, t)
  if (propio) return propio
  if (esNoDisponible(error)) return t(MENSAJE_NO_DISPONIBLE)
  return error.status === 403 ? t('Tu rol no puede generar el calendario.') : error.message
}
