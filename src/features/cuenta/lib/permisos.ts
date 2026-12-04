import { hasAnyRole } from '@/features/auth'

/** Roles autorizados para acceder al reporte de estado de cuenta (CTA-01) desde el detalle. */
export const ROLES_ESTADO_CUENTA = ['ASESOR', 'CAJERO', 'SUPERVISOR', 'ADMIN', 'CUMPLIMIENTO'] as const

/** Determina si el usuario tiene un rol autorizado para ver la acción «Estado de cuenta». */
export function puedeVerEstadoCuenta(roles: readonly string[] | undefined | null): boolean {
  if (!roles?.length) return false
  return hasAnyRole(roles, ROLES_ESTADO_CUENTA)
}
