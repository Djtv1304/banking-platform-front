import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { buscarUsuarios } from '@/features/auditoria/api/auditoria.api'

export const MIN_CARACTERES_USUARIO = 2
const ESPERA_MS = 300

/** Búsqueda de usuarios con espera: no consulta mientras se escribe ni con menos de 2 caracteres. */
export function useBuscarUsuarios(texto: string) {
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(texto.trim()), ESPERA_MS)
    return () => clearTimeout(t)
  }, [texto])
  return useQuery({
    queryKey: ['auditoria', 'usuarios', q],
    queryFn: ({ signal }) => buscarUsuarios(q, signal),
    enabled: q.length >= MIN_CARACTERES_USUARIO,
    staleTime: 30_000,
    gcTime: 0,
    retry: false,
  })
}
