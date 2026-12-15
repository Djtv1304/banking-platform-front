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
