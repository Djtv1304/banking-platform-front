import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import {
  crearConcepto,
  editarConcepto,
  editarTipoAsiento,
  listarConceptos,
  listarTiposAsiento,
} from '@/features/contabilidad/api/tipos-conceptos.api'
import type { CambiosConcepto, CambiosTipoAsiento, ConceptoNuevo } from '@/features/contabilidad/api/tipos-conceptos.contract'

const CLAVE_TIPOS = ['contabilidad', 'tipos-asiento'] as const
const CLAVE_CONCEPTOS = ['contabilidad', 'conceptos'] as const
/** Las plantillas muestran el nombre del tipo y del concepto */
const CLAVE_PLANTILLAS = ['contabilidad', 'plantillas'] as const

const reintentar = (fallos: number, error: Error) =>
  fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

export const useTiposAsiento = (habilitado = true) =>
  useQuery({ queryKey: CLAVE_TIPOS, queryFn: listarTiposAsiento, retry: reintentar, enabled: habilitado })

export const useConceptos = () => useQuery({ queryKey: CLAVE_CONCEPTOS, queryFn: listarConceptos, retry: reintentar })

/** También tras un error: un rechazo suele decir que la lista en pantalla ya no está al día */
function useRefrescar(clave: readonly string[]) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: clave }),
      queryClient.invalidateQueries({ queryKey: CLAVE_PLANTILLAS }),
    ])
}

export function useEditarTipoAsiento() {
  const onSettled = useRefrescar(CLAVE_TIPOS)
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: CambiosTipoAsiento }) => editarTipoAsiento(id, cambios),
    onSettled,
  })
}

export function useCrearConcepto() {
  const onSettled = useRefrescar(CLAVE_CONCEPTOS)
  return useMutation({ mutationFn: (concepto: ConceptoNuevo) => crearConcepto(concepto), onSettled })
}

export function useEditarConcepto() {
  const onSettled = useRefrescar(CLAVE_CONCEPTOS)
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: CambiosConcepto }) => editarConcepto(id, cambios),
    onSettled,
  })
}
