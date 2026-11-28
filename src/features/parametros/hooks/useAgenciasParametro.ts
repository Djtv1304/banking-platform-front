import { useQuery } from '@tanstack/react-query'
import { obtenerContextoAgencias, useAuthStore } from '@/features/auth'
import { listarAgencias } from '@/features/organizacion'
import { opcionesAgencia } from '@/features/parametros/lib/alcance'

/**
 * Agencias que el usuario puede consultar o programar, marcando la matriz.
 * El tipo de agencia solo lo publica el catalogo de organizacion (rol ADMIN); sin el,
 * las agencias se listan igual pero ninguna se identifica como matriz.
 */
export function useAgenciasParametro() {
  const esAdmin = useAuthStore(s => s.user?.roles.includes('ADMIN') ?? false)
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal) })
  const catalogo = useQuery({ queryKey: ['organizacion', 'agencias', 'tipos-parametros'], queryFn: ({ signal }) => listarAgencias(signal), enabled: esAdmin, retry: false, staleTime: 5 * 60_000 })
  const agencias = opcionesAgencia(contexto.data?.agenciasPermitidas ?? [], catalogo.data ?? [])
  return { agencias, alcanceGlobal: contexto.data?.alcanceGlobal ?? false, cargando: contexto.isPending || (esAdmin && catalogo.isPending) }
}
