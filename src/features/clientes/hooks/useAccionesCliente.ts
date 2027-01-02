import { usePuedeFuncion, useAuthStore, usePermisos } from '@/features/auth'
import type { Cliente } from '@/features/clientes/api/clientes.contract'
import { accesoGestionClientes } from '@/features/clientes/lib/gestion-clientes'

/** Roles de la unión de fichas (CLI-I02) */
const ROLES_UNION = ['ASESOR', 'SUPERVISOR', 'ADMIN']

/** E5-04 / E5-07 · Qué acciones de la ficha puede usar la persona sobre este cliente (mismo criterio que el backend) */
export function useAccionesCliente(cliente: Pick<Cliente, 'estado'>) {
  const roles = useAuthStore((estado) => estado.user?.roles)
  const anterior = accesoGestionClientes(roles ?? [], usePermisos())
  const edicion = usePuedeFuncion('clientes.editar', anterior.edicion)
  const estado = usePuedeFuncion('clientes.cambiarEstado', anterior.estado)
  const historial = usePuedeFuncion('clientes.verHistorial', anterior.historial)
  const correos = usePuedeFuncion('clientes.correos.consultar', anterior.consulta)
  const gestionarCorreos = usePuedeFuncion('clientes.correos.gestionar', anterior.edicion)
  const eliminado = cliente.estado === 'Eliminado'
  return {
    // E5-04: nada se edita con el cliente bloqueado o eliminado; su estado sí puede cambiar.
    edicion: edicion && !eliminado && cliente.estado !== 'Bloqueado',
    estado: estado && !eliminado,
    historial,
    unir: !eliminado && (roles ?? []).some((rol) => ROLES_UNION.includes(rol.trim().toUpperCase())),
    correos,
    gestionarCorreos,
    edicionBloqueada: edicion && cliente.estado === 'Bloqueado',
  }
}
