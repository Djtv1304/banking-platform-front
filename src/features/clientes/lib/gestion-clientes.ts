import { hasPermission, PERMISOS } from '@/shared/lib'
import type { EstadoDestino } from '@/features/clientes/api/gestion-clientes'

const rolesConsulta = ['ASESOR', 'CAJERO', 'SUPERVISOR', 'ADMIN']
const rolesHistorial = ['SUPERVISOR', 'AUDITOR', 'ADMIN']

/** Consultar e historial por rol; editar y cambiar estado por permiso de WorkOS */
export function accesoGestionClientes(roles: readonly string[], permisos: readonly string[] = []) {
  const normalizados = roles.map((rol) => rol.trim().toUpperCase())
  const tieneRol = (permitidos: string[]) => normalizados.some((rol) => permitidos.includes(rol))
  return {
    consulta: tieneRol(rolesConsulta),
    edicion: hasPermission(permisos, PERMISOS.clientesEditar),
    estado: hasPermission(permisos, PERMISOS.clientesEstado),
    historial: tieneRol(rolesHistorial),
  }
}

const transiciones: Partial<Record<string, EstadoDestino[]>> = {
  Activo: ['Inactivo', 'Suspendido', 'Bloqueado', 'Eliminado'],
  Inactivo: ['Activo', 'Eliminado'],
  Suspendido: ['Activo', 'Eliminado'],
  Bloqueado: ['Activo', 'Eliminado'],
  Pendiente: ['Eliminado'],
  Cerrado: ['Eliminado'],
  Eliminado: [],
}

export function estadosPermitidos(actual: string) {
  return transiciones[actual] ?? []
}

/** E5-07 · Texto del botón de cada cambio de estado; eliminar se marca como destructivo */
export function accionEstado(actual: string, destino: EstadoDestino): { etiqueta: string; destructiva: boolean } {
  switch (destino) {
    case 'Activo': return { etiqueta: actual === 'Bloqueado' ? 'Desbloquear' : 'Reactivar', destructiva: false }
    case 'Inactivo': return { etiqueta: 'Inactivar', destructiva: false }
    case 'Suspendido': return { etiqueta: 'Suspender', destructiva: false }
    case 'Bloqueado': return { etiqueta: 'Bloquear', destructiva: false }
    case 'Eliminado': return { etiqueta: 'Eliminar cliente', destructiva: true }
  }
}

/** E5-07 · Transiciones que requieren aprobación de otra persona (202) */
export function requiereAprobacionEstado(actual: string, destino: string): boolean {
  if (destino === 'Bloqueado' || destino === 'Eliminado') return true
  if (destino === 'Activo' && actual === 'Bloqueado') return true
  return false
}

/** E5-05 · Respaldo por rol mientras la autorización por funciones no esté activa */
export function accesoDatosSensibles(roles: readonly string[], permisos: readonly string[] = []) {
  const normalizados = roles.map((rol) => rol.trim().toUpperCase())
  const tieneRol = (permitidos: string[]) => normalizados.some((rol) => permitidos.includes(rol))
  return {
    verSensible: tieneRol(['ASESOR', 'SUPERVISOR', 'ADMIN']),
    exportar: tieneRol(['SUPERVISOR', 'ADMIN']) && hasPermission(permisos, PERMISOS.organizacionExportar),
  }
}
