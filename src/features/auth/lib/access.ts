/*
 * Perfiles de acceso de la UI, derivados de los roles que devuelve GET /api/v1/auth/me.
 *
 * - admin:   ve todas las opciones del sidebar y todas las rutas.
 * - cliente: cliente de la cooperativa que usa la banca virtual.
 * - staff:   cualquier otro rol (personal del banco: cajero, asesor, jefe de agencia…).
 *
 * ⚠️ Esto solo decide qué se MUESTRA. Cada endpoint del backend debe validar sus propios permisos.
 * ⚠️ Confirmar con el backend/WorkOS los slugs exactos de los roles y ajustarlos aquí.
 */
export { hasPermission, PERMISOS, type Permiso } from '@/shared/lib'

export const ROLES = {
  admin: 'admin',
  cliente: 'cliente',
} as const

export type AccessProfile = 'admin' | 'staff' | 'cliente'

/** CLI-02 y CLI-03/04: compartidas por navegación, rutas y accesos rápidos. */
const rolesConsultaClientes = ['ASESOR', 'CAJERO', 'SUPERVISOR', 'ADMIN'] as const

export const CLIENTES_ROLES = {
  consultar: rolesConsultaClientes,
  ficha: [...rolesConsultaClientes, 'AUDITOR'],
} as const

const rolesConsultaCupos = ['ASESOR', 'SUPERVISOR', 'ADMIN'] as const

/** Contratos de consulta existentes; compartidos entre menu y rutas. */
export const CUENTAS_ROLES = {
  consultar: ['ASESOR', 'CAJERO', 'SUPERVISOR', 'ADMIN', 'CUMPLIMIENTO'],
  movimientos: ['ASESOR', 'CAJERO', 'SUPERVISOR', 'ADMIN', 'CUMPLIMIENTO'],
  cupos: rolesConsultaCupos,
  rutaCupos: [...rolesConsultaCupos, 'AUDITOR'],
} as const

export const TARJETAS_ROLES = {
  consultar: ['ASESOR', 'SUPERVISOR', 'ADMIN'],
} as const

/** Roles de entrada; cada operación conserva sus controles en el servidor. */
export const CREDITOS_ROLES = {
  modulo: ['ASESOR', 'ADMIN', 'APROBADOR_CREDITO', 'SUPERVISOR', 'CAJERO', 'CONTADOR', 'AUDITOR'],
  revision: ['APROBADOR_CREDITO'],
  desembolso: ['SUPERVISOR', 'ADMIN'],
  consultar: ['ASESOR', 'ADMIN'],
  pagarCuota: ['CAJERO'],
  validarEvidencia: ['SUPERVISOR', 'ADMIN'],
  seguimiento: ['AUDITOR', 'CONTADOR', 'ADMIN'],
} as const

export const ORGANIZACION_ROLES = {
  entidad: ['ASESOR', 'ADMIN'],
  // Consultan SUPERVISOR y AUDITOR; crear, editar y cambiar estado siguen siendo de ADMIN
  agencias: ['ADMIN', 'SUPERVISOR', 'AUDITOR'],
  // PAR-I06: consulta; las escrituras son solo de ADMIN
  organigrama: ['ADMIN', 'SUPERVISOR', 'AUDITOR'],
  // GOB-I01: consulta; las escrituras son solo de ADMIN
  gobierno: ['ADMIN', 'SUPERVISOR', 'AUDITOR'],
} as const

/** E8-01: consulta de la bitácora de auditoría. Exportar exige además org-exportar. */
export const AUDITORIA_ROLES: readonly string[] = ['ADMIN', 'SUPERVISOR', 'AUDITOR']

/** Permisos concretos de UI; el backend sigue siendo quien autoriza la operación. */
export function hasAnyRole(roles: readonly string[], allowed: readonly string[]) {
  return roles.some((role) => allowed.includes(role.trim().toUpperCase()))
}

/**
 * Si el usuario tiene varios roles gana el de mayor alcance: admin > staff > cliente.
 * Sin roles se trata como cliente (el perfil con menos opciones).
 */
export function getAccessProfile(roles: readonly string[]): AccessProfile {
  const normalized = roles.map((role) => role.trim().toLowerCase())
  if (normalized.includes(ROLES.admin)) return 'admin'
  if (normalized.some((role) => role !== ROLES.cliente)) return 'staff'
  return 'cliente'
}

/** `allowed` vacío o ausente = visible para todos. El admin siempre tiene acceso. */
export function canAccess(profile: AccessProfile, allowed?: readonly AccessProfile[]) {
  return !allowed?.length || profile === 'admin' || allowed.includes(profile)
}
