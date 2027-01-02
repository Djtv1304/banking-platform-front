import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { generarCalendario, obtenerCalendario } from '@/features/contabilidad/api/calendario-anual.api'
import { reintentar } from '@/features/contabilidad/hooks/useCierreDiario'

/** Dentro de la clave de las fechas contables: un feriado nuevo también la refresca */
const CLAVE_FECHAS = ['contabilidad', 'fecha-contable'] as const

export const useCalendarioAnual = () =>
  useQuery({ queryKey: [...CLAVE_FECHAS, 'calendario'], queryFn: obtenerCalendario, retry: reintentar })

/** También si falla: un rechazo suele significar que otra persona ya lo generó o cambió los feriados */
export function useGenerarCalendario() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: generarCalendario,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_FECHAS }),
  })
}
