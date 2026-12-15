import { useQuery } from '@tanstack/react-query'

import { obtenerContextoAgencias } from '@/features/auth'
import { useAgencias } from '@/features/catalogos'

/** Contexto de agencias de la sesión: `idAgencia` es la agencia operativa que el backend aplica a la supervisión */
export const useContextoAgencias = () =>
  useQuery({
    queryKey: ['auth', 'agencias'],
    queryFn: ({ signal }) => obtenerContextoAgencias(signal),
    retry: false,
  })

export function useAgenciasCaja() {
  const contexto = useContextoAgencias()
  const alcanceGlobal = contexto.data?.alcanceGlobal === true
  const idAgencia = contexto.data?.idAgencia
  const visibles = contexto.data?.agenciasPermitidas ?? []
  const catalogo = useAgencias()
  function nombreAgencia(id: string | null | undefined) {
    return catalogo.data.find(agencia => agencia.idAgencia === id)?.nombre
      || visibles.find(agencia => agencia.idAgencia === id)?.codigo || id || 'Sin agencia'
  }
  function puedeConsultar(agencia: string) {
    return alcanceGlobal || visibles.some(fila => fila.idAgencia === agencia)
  }
  return { alcanceGlobal, idAgencia, visibles, puedeConsultar, nombreAgencia }
}
