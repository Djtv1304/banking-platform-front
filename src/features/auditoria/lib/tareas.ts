import { hasAnyRole } from '@/features/auth'
import type { TareaSistema } from '@/features/auditoria/api/tareas.contract'

/** Solo ADMIN puede reejecutar manualmente tareas marcadas con `permiteManual`. */
export function puedeReejecutarTarea(roles: readonly string[], tarea: Pick<TareaSistema, 'permiteManual'>): boolean {
  return tarea.permiteManual && hasAnyRole(roles, ['ADMIN'])
}
