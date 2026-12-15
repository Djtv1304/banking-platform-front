import { hasAnyRole, hasPermission, PERMISOS, useAuthStore, usePermisos, type Permiso } from '@/features/auth'
import { ROLES_CREAR_ORDEN, ROLES_PREPARAR_RECIBIDAS } from '@/features/interbancarias/api/interbancarias.contract'

export interface AccesoInterbancario {
  consultarEnviadas: boolean
  /** tib-orden-crear y rol ASESOR o CAJERO (ordenes._creador) */
  crearOrden: boolean
  /** tib-lote-operar: lotes, descarga, resultados y motivos */
  operarLote: boolean
  consultarRecibidas: boolean
  /** tib-recibidas-preparar y rol CONTADOR o SUPERVISOR (recepcion.exigir_preparacion), también para el tránsito */
  prepararRecibidas: boolean
}

/** Calcula lo que la interfaz muestra. El backend vuelve a validar permiso, rol, agencia y separación de funciones */
export function calcularAcceso(acciones: readonly string[], roles: readonly string[]): AccesoInterbancario {
  const puede = (permiso: Permiso) => hasPermission(acciones, permiso)
  return {
    consultarEnviadas: puede(PERMISOS.interbancariasEnviadasConsultar),
    crearOrden: puede(PERMISOS.interbancariasCrear) && hasAnyRole(roles, ROLES_CREAR_ORDEN),
    operarLote: puede(PERMISOS.interbancariasOperarLote),
    consultarRecibidas: puede(PERMISOS.interbancariasRecibidasConsultar),
    prepararRecibidas: puede(PERMISOS.interbancariasRecibidasPreparar) && hasAnyRole(roles, ROLES_PREPARAR_RECIBIDAS),
  }
}

export function useAccesoInterbancario(): AccesoInterbancario {
  const acciones = usePermisos()
  const roles = useAuthStore((s) => s.user?.roles) ?? []
  return calcularAcceso(acciones, roles)
}
