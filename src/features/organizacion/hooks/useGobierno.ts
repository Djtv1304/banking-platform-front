import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'

import { obtenerGobierno } from '@/features/organizacion/api/gobierno.api'
import type { Gobierno, Miembro } from '@/features/organizacion/api/gobierno.contract'
import { diaAnterior } from '@/features/organizacion/lib/gobierno'

export const GOBIERNO_KEY = ['organizacion', 'gobierno'] as const

const consulta = (fecha: string) => ({
  queryKey: [...GOBIERNO_KEY, fecha],
  queryFn: ({ signal }: { signal: AbortSignal }) => obtenerGobierno(fecha, signal),
  retry: false,
})

export const useGobierno = (fecha: string) => useQuery(consulta(fecha))

/**
 * A quién puede reemplazar un miembro nuevo: quien dejó una vacante, quien sigue en funciones con el período vencido
 * y quien cesó después de la fecha consultada.
 * El aviso de vacante solo trae el id; el nombre sale del listado de su último día en el cargo.
 */
export function useReemplazables({ avisos, miembros }: Gobierno): Miembro[] {
  const vacantes = avisos.flatMap((a) => a.codigo === 'VACANTE' && a.idMiembro !== null && typeof a.parametros.fechaCese === 'string'
    ? [{ idMiembro: a.idMiembro, fecha: diaAnterior(a.parametros.fechaCese) }] : [])
  const listados = useQueries({ queries: [...new Set(vacantes.map((v) => v.fecha))].map(consulta) })
  const cesados = listados.flatMap((l) => l.data?.miembros ?? []).filter((m) => vacantes.some((v) => v.idMiembro === m.idMiembro))
  const todos = [...miembros.filter((m) => m.idMiembro !== null && (m.fechaCese !== null || m.estado === 'EnFuncionesHastaReemplazo')), ...cesados]
  return [...new Map(todos.map((m) => [m.idMiembro, m])).values()]
}

/** Cualquier escritura relee el listado, también si falló: un rechazo por versión deja a la vista los datos actuales. */
/** `gcTime: 0` para lo que lleva datos delicados: no queda en la caché de escrituras. */
export function useEscrituraGobierno<V, R>(mutationFn: (datos: V) => Promise<R>, gcTime?: number) {
  const client = useQueryClient()
  return useMutation({ mutationFn, retry: false, gcTime, onSettled: () => client.invalidateQueries({ queryKey: GOBIERNO_KEY }) })
}
