import { LOCALES, type Language } from '@/shared/i18n/language-store'
import { translate, type Message } from '@/shared/i18n/catalog'
import type { ApiError } from '@/shared/api'
import type { Tarjeta, TipoTarjeta } from '@/features/tarjetas/api/tarjetas.contract'

/* Cómo se muestran los datos de una tarjeta (sin UI, para poder probarlo aparte) */

/**
 * «9 de noviembre de 2026». Un `YYYY-MM-DD` es un día sin hora: se formatea en UTC o se correría un
 * día en Ecuador. De una fecha con hora (resolución) se toma el día que escribió el backend.
 */
export function formatearDia(valor: string | null | undefined, idioma: Language = 'es') {
  if (!valor) return '—'
  const dia = /^\d{4}-\d{2}-\d{2}/.exec(valor)?.[0]
  const fecha = dia ? new Date(`${dia}T00:00:00Z`) : null
  return fecha && !Number.isNaN(fecha.getTime()) ? new Intl.DateTimeFormat(LOCALES[idioma], { dateStyle: 'long', timeZone: 'UTC' }).format(fecha) : valor
}

export const etiquetaTipo = (tipo: TipoTarjeta, idioma: Language = 'es') => translate(idioma, tipo === 'Debito' ? 'Débito' : 'Crédito')

export type TonoEstado = 'pendiente' | 'activa' | 'inactiva' | 'bloqueada' | 'terminal' | 'desconocido'

const TONOS: Record<string, TonoEstado> = {
  Solicitada: 'pendiente',
  Aprobada: 'pendiente',
  Generada: 'pendiente',
  Activa: 'activa',
  Inactiva: 'inactiva',
  Bloqueada: 'bloqueada',
  Cancelada: 'terminal',
  Anulada: 'terminal',
  Vencida: 'terminal',
  Cerrada: 'terminal',
}

/** Main y develop tienen estados distintos: uno que no conocemos se muestra con su texto y sin énfasis */
export const etiquetaEstado = (estado: string, idioma: Language = 'es') => Object.hasOwn(TONOS, estado) ? translate(idioma, estado as Message) : estado

export const tonoEstado = (estado: string): TonoEstado => TONOS[estado] ?? 'desconocido'

/** «No», «Sí, de la tarjeta 12» o «Sí» (si el backend no informa la titular) */
export function descripcionExtension({ esExtension, idTarjetaTitular }: Pick<Tarjeta, 'esExtension' | 'idTarjetaTitular'>, idioma: Language = 'es') {
  if (!esExtension) return translate(idioma, 'No')
  return idTarjetaTitular === null ? translate(idioma, 'Sí') : translate(idioma, 'Sí, de la tarjeta {id}', { id: idTarjetaTitular })
}

export const TARJETA_INEXISTENTE = 'No existe una tarjeta con ese ID.'

const MENSAJES: Record<string, Message> = {
  TARJETA_NO_ENCONTRADA: TARJETA_INEXISTENTE,
  DATOS_INVALIDOS: 'Revisa los filtros: hay valores que no son válidos.',
}

/** Errores de TAR-02/03 por `code`; los demás muestran el mensaje del backend */
export function mensajeRespuestaTarjetas(error: ApiError, idioma: Language = 'es') {
  return error.code === 'respuesta_invalida' ? translate(idioma, 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.') : error.message
}

export function mensajeErrorTarjetas(error: ApiError, idioma: Language = 'es') {
  if (error.status === 403) return translate(idioma, 'No tienes permiso para consultar tarjetas.')
  return Object.hasOwn(MENSAJES, error.code) ? translate(idioma, MENSAJES[error.code]) : mensajeRespuestaTarjetas(error, idioma)
}
