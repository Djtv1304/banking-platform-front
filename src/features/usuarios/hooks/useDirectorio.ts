import { useAuthStore, usePermisos, usePuedeFuncion } from '@/features/auth'
import { accesoUsuarios, esAdministradorGlobal } from '@/features/usuarios/lib/acceso'

export function useDirectorio() {
  const user = useAuthStore(s => s.user)
  const acceso = accesoUsuarios(user?.roles ?? [], usePermisos())
  const administrar = usePuedeFuncion('usuarios.administrar', acceso.creacion)
  const global = acceso.consulta && administrar && esAdministradorGlobal(user?.roles ?? [])
  return {
    solicitar: global && user?.permisos.includes('seg:directorio:solicitar'),
    consultarMfa: global && user?.permisos.some(p => p === 'seg:mfa:solicitar' || p === 'seg:mfa:aprobar'),
    excepcion: global && user?.permisos.includes('seg:mfa:solicitar'),
    desbloquear: global && user?.permisos.includes('seg:personal:desbloquear'),
    sincronizar: global && user?.permisos.includes('seg:directorio:sincronizar'),
  }
}
