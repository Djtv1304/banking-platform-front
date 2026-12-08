import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import type { ReversoBody } from '@/features/transacciones/api/transacciones.contract'
import { listarTransacciones, obtenerTransaccion, reversarTransaccion } from '@/features/transacciones/api/transacciones.api'

export const TRANSACCIONES_KEY = ['transacciones'] as const

/** Un 4xx (rango inválido, sin acceso, no encontrada) no cambia por reintentar */
const reintentar = (fallos: number, error: Error) => fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

export const useTransacciones = (params: Record<string, string>) =>
  useQuery({
    queryKey: [...TRANSACCIONES_KEY, 'lista', params],
    queryFn: ({ signal }) => listarTransacciones(params, signal),
    retry: reintentar,
    staleTime: 0,
    // Al cambiar de página u orden se mantiene la anterior hasta que llega la nueva
    placeholderData: keepPreviousData,
  })

export const useTransaccion = (idTransaccion: number | null) =>
  useQuery({
    queryKey: [...TRANSACCIONES_KEY, 'detalle', idTransaccion],
    queryFn: ({ signal }) => obtenerTransaccion(idTransaccion as number, signal),
    enabled: idTransaccion !== null,
    retry: reintentar,
  })

/** La original pasa a Reversada y aparece el espejo: se refrescan la lista y los detalles */
export function useReversarTransaccion(idTransaccion: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ReversoBody) => reversarTransaccion(idTransaccion, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TRANSACCIONES_KEY }),
  })
}
