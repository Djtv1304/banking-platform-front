import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { listarAvisosEncargo, listarEncargos, obtenerOrganigrama } from '@/features/organizacion/api/organigrama.api'

export const ORGANIGRAMA_KEY = ['organizacion', 'organigrama'] as const
const ENCARGOS_KEY = ['organizacion', 'encargos'] as const

export const useOrganigrama = (fecha: string) =>
  useQuery({ queryKey: [...ORGANIGRAMA_KEY, fecha], queryFn: ({ signal }) => obtenerOrganigrama(fecha, signal), retry: false })

export const useEncargos = () =>
  useQuery({ queryKey: [...ENCARGOS_KEY, 'lista'], queryFn: ({ signal }) => listarEncargos(signal), retry: false })

/** Sin sondeo: el servidor audita cada consulta y el aviso se marca una vez al día. */
export function useAvisosEncargo() {
  const idUsuario = useAuthStore((s) => s.user?.idUsuario)
  return useQuery({
    queryKey: [...ENCARGOS_KEY, 'avisos', idUsuario],
    queryFn: ({ signal }) => listarAvisosEncargo(signal),
    enabled: Boolean(idUsuario),
    staleTime: 5 * 60_000,
    retry: false,
  })
}

/** Cualquier escritura relee el organigrama, los encargos y el acceso a aprobaciones, también si falló. */
export function useEscrituraOrganigrama<V, R>(mutationFn: (datos: V) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    retry: false,
    onSettled: () => Promise.all([ORGANIGRAMA_KEY, ENCARGOS_KEY, ['aprobaciones']].map((queryKey) => client.invalidateQueries({ queryKey }))),
  })
}
