import { useQuery } from '@tanstack/react-query'

import { obtenerContextoAgencias } from '@/features/auth'

/** Quien también opera en caja o asesoría solo actúa sobre su agencia de trabajo (lo exige el servidor) */
export function useAlcanceOficina() {
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  return (idAgencia: string) => contexto.data !== undefined && !contexto.data.alcanceGlobal && contexto.data.idAgencia !== idAgencia
}
