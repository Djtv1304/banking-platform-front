import { useMemo } from 'react'
import { Outlet } from 'react-router'
import { useAuthStore } from '@/features/auth'
import { ContextoRetorno, crearRetorno } from '@/features/clientes/lib/retorno-busqueda'

// La memoria vive exclusivamente mientras las rutas de búsqueda/ficha permanecen montadas.
export function RetornoBusquedaClientes() {
  const identidad = useAuthStore((s) => JSON.stringify([s.status, s.user?.idUsuario, s.user?.idOrganizacion, s.user?.idAgencia]))
  const retorno = useMemo(() => { void identidad; return crearRetorno() }, [identidad])
  return <ContextoRetorno.Provider value={retorno}><Outlet key={identidad} /></ContextoRetorno.Provider>
}
