import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import { cerrarDia, obtenerCierrePendiente } from '@/features/contabilidad/api/cierre-diario.api'

const CLAVE = ['contabilidad', 'cierre-diario'] as const
export const CLAVE_CIERRE_MENSUAL = ['contabilidad', 'cierre-mensual'] as const

export const reintentar = (fallos: number, error: Error) =>
  fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

/** Día que toca cerrar y el resultado de cada verificación */
export const useCierrePendiente = (habilitado: boolean) =>
  useQuery({ queryKey: [...CLAVE, 'pendiente'], queryFn: obtenerCierrePendiente, enabled: habilitado, retry: reintentar })

/** Cerrar un día cambia lo que toca cerrar, el estado de los días consultados, lo que admite asientos y lo que le falta al mes */
export function useCerrarDia() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (fecha: string) => cerrarDia(fecha),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: CLAVE }),
        queryClient.invalidateQueries({ queryKey: CLAVE_CIERRE_MENSUAL }),
        queryClient.invalidateQueries({ queryKey: ['contabilidad', 'fecha-contable'] }),
      ]),
  })
}
