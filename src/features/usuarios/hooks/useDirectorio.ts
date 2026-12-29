import { useAuthStore, usePermisos, usePuedeFuncion } from '@/features/auth'
import { accesoUsuarios } from '@/features/usuarios/lib/acceso'

export function useDirectorio() {
  const user = useAuthStore(s => s.user)
  const acceso = accesoUsuarios(user?.roles ?? [], usePermisos())
  const administrar = usePuedeFuncion('usuarios.administrar', acceso.creacion)
  return {
    solicitar: acceso.consulta && administrar && user?.permisos.includes('seg:directorio:solicitar'),
    sincronizar: acceso.consulta && user?.permisos.includes('seg:directorio:sincronizar'),
  }
}
