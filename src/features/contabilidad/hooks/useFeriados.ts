import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import { crearFeriado, editarFeriado, eliminarFeriado, listarFeriados } from '@/features/contabilidad/api/feriados.api'
import type { FeriadoEntrada, FeriadoParche } from '@/features/contabilidad/api/feriados.contract'

const CLAVE = ['contabilidad', 'feriados'] as const

const reintentar = (fallos: number, error: Error) =>
  fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

/** Feriados cuyo rango toca el año */
export const useFeriados = (anio: number) =>
  useQuery({ queryKey: [...CLAVE, anio], queryFn: () => listarFeriados(anio), retry: reintentar })

/** Un feriado cambia el calendario: se refrescan la lista y las fechas contables consultadas */
function useAlTerminar() {
  const queryClient = useQueryClient()
  return () => Promise.all([
    queryClient.invalidateQueries({ queryKey: CLAVE }),
    queryClient.invalidateQueries({ queryKey: ['contabilidad', 'fecha-contable'] }),
  ])
}

export function useCrearFeriado() {
  const alTerminar = useAlTerminar()
  return useMutation({ mutationFn: (body: FeriadoEntrada) => crearFeriado(body), onSuccess: alTerminar })
}

export function useEditarFeriado() {
  const alTerminar = useAlTerminar()
  return useMutation({
    mutationFn: ({ id, parche }: { id: number; parche: FeriadoParche }) => editarFeriado(id, parche),
    onSuccess: alTerminar,
  })
}

export function useEliminarFeriado() {
  const alTerminar = useAlTerminar()
  return useMutation({ mutationFn: (id: number) => eliminarFeriado(id), onSuccess: alTerminar })
}
