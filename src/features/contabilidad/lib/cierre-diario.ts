import { isMessage, translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import type { ApiError } from '@/shared/api'
import type { TonoInsignia } from '@/shared/ui'
import type { PasoCierre } from '@/features/contabilidad/api/cierre-diario.contract'
import { MENSAJE_NO_DISPONIBLE, esNoDisponible } from '@/features/contabilidad/lib/mensajes'

/** Quién consulta y cierra el día (el backend exige además la agencia Matriz) */
export const ROLES_CIERRE = ['CONTADOR', 'ADMIN', 'SUPERVISOR'] as const

export const FUNCION_CONSULTAR_CIERRE = 'contabilidad.cierre.consultar'
export const FUNCION_CERRAR_DIA = 'contabilidad.cierre.cerrar'

export const tieneRolCierre = (roles: readonly string[] | undefined) =>
  !!roles?.some((rol) => (ROLES_CIERRE as readonly string[]).includes(rol))

export const ESTADO_PASO: Record<PasoCierre['estado'], { texto: string; tono: TonoInsignia }> = {
  OK: { texto: 'Correcto', tono: 'exito' },
  FALLIDO: { texto: 'Bloquea', tono: 'peligro' },
  NO_DISPONIBLE: { texto: 'No disponible', tono: 'neutro' },
}

const MENSAJES: Record<string, string> = {
  CIERRE_BLOQUEADO: 'No se puede cerrar: hay verificaciones pendientes.',
  DIA_ANTERIOR_ABIERTO: 'Primero hay que cerrar los días contables anteriores.',
  DIA_ANTERIOR_AL_INICIO: 'El día es anterior al último cierre y ya no se cierra.',
  DIA_YA_CERRADO: 'Ese día ya está cerrado.',
  DIA_EN_CURSO: 'Solo se cierran días contables ya terminados.',
  DIA_NO_CONTABLE: 'Ese día no es contable: no se cierra.',
  FECHA_NO_ENCONTRADA: 'La fecha no está en el calendario contable.',
  ACCESO_EXCLUSIVO_MATRIZ: 'El día solo se cierra desde la agencia Matriz.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
}

export function mensajeErrorCierre(error: ApiError, operacion: 'consulta' | 'cierre', language: Language = 'es') {
  if (esNoDisponible(error)) return translate(language, MENSAJE_NO_DISPONIBLE)
  if (MENSAJES[error.code]) {
    const mensaje = MENSAJES[error.code]
    return isMessage(mensaje) ? translate(language, mensaje) : mensaje
  }
  if (error.status === 403) {
    return operacion === 'consulta' ? translate(language, 'Tu rol no tiene acceso al cierre diario.') : translate(language, 'Tu rol no puede cerrar el día.')
  }
  return error.message
}
