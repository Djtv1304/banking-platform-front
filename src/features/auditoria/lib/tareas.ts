import { hasAnyRole } from '@/features/auth'
import type { TareaSistema } from '@/features/auditoria/api/tareas.contract'

/** Solo ADMIN puede reejecutar manualmente tareas marcadas con `permiteManual`. */
export function puedeReejecutarTarea(roles: readonly string[], tarea: Pick<TareaSistema, 'permiteManual'>): boolean {
  return tarea.permiteManual && hasAnyRole(roles, ['ADMIN'])
}

/** Tareas cuya desactivación deja ciega la plataforma; el backend exige confirmación explícita. */
export const TAREAS_CRITICAS: readonly string[] = ['AUD_VERIFICAR_INTEGRIDAD', 'AUD_EVALUAR_ALERTAS', 'SIS_VIGILANTE']

export function esTareaCritica(codigo: string): boolean {
  return TAREAS_CRITICAS.includes(codigo)
}

/** Activar/desactivar exige el mismo acceso que reejecutar (solo ADMIN), aunque la tarea no admita disparo manual. */
export function puedeCambiarEstadoTarea(roles: readonly string[]): boolean {
  return hasAnyRole(roles, ['ADMIN'])
}

/** «A» = Activa, «I» = Inactiva; cualquier otro valor se muestra tal cual. */
export function etiquetaEstadoTarea(estado: string): string {
  if (estado === 'A') return 'Activa'
  if (estado === 'I') return 'Inactiva'
  return estado
}

/** Solo ADMIN edita el horario, y únicamente de tareas que el planificador conoce (`tipoHorario`). */
export function puedeEditarHorarioTarea(roles: readonly string[], tarea: Pick<TareaSistema, 'tipoHorario'>): boolean {
  return tarea.tipoHorario !== null && hasAnyRole(roles, ['ADMIN'])
}

const HORA_VALIDA = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * Valida el valor escrito: hora HH:MM (diarias y anual) o minutos enteros 1..1440 (periódicas),
 * sin superar la ventana esperada. Devuelve el cuerpo para la API o el mensaje de error.
 */
export function validarHorarioTarea(
  tarea: Pick<TareaSistema, 'tipoHorario' | 'ventanaEsperadaMin'>,
  valor: string,
): { horario: { hora: string } | { intervaloSegundos: number } } | { error: string } {
  const texto = valor.trim()
  if (tarea.tipoHorario === 'intervalo') {
    if (!/^\d+$/.test(texto)) return { error: 'Indique los minutos como número entero.' }
    const minutos = Number(texto)
    if (minutos < 1 || minutos > 1440) return { error: 'El intervalo debe estar entre 1 y 1440 minutos.' }
    if (tarea.ventanaEsperadaMin != null && minutos > tarea.ventanaEsperadaMin) {
      return { error: `El intervalo no puede superar la ventana esperada (${tarea.ventanaEsperadaMin} min).` }
    }
    return { horario: { intervaloSegundos: minutos * 60 } }
  }
  if (!HORA_VALIDA.test(texto)) return { error: 'Indique la hora con formato HH:MM (de 00:00 a 23:59).' }
  return { horario: { hora: texto } }
}
