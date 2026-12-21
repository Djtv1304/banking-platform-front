import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { confirmarInicioDesdeCero, obtenerEstadoApertura } from '@/features/contabilidad/api/apertura.api'
import { reintentar } from '@/features/contabilidad/hooks/useCierreDiario'

export const CLAVE_APERTURA = ['contabilidad', 'apertura'] as const

export const useEstadoApertura = () =>
  useQuery({ queryKey: CLAVE_APERTURA, queryFn: obtenerEstadoApertura, retry: reintentar, staleTime: 60_000 })

/** También tras un 409: el estado ya cambió (otra persona confirmó o se aprobó la apertura) */
export function useConfirmarInicio() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: confirmarInicioDesdeCero,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_APERTURA }),
  })
}
