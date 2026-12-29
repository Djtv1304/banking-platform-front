import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { obtenerReglaCalendario, solicitarReglaCalendario } from '@/features/organizacion/api/regla-calendario.api'
import type { ReglaCalendarioNueva } from '@/features/organizacion/api/regla-calendario.contract'
import { reglasSinHabilitar } from '@/features/organizacion/lib/regla-calendario'
import { toApiError } from '@/shared/api'

export function useReglaCalendario(idSubProducto: number) {
  return useQuery({
    queryKey: ['productos', 'regla-calendario', idSubProducto],
    queryFn: ({ signal }) => obtenerReglaCalendario(idSubProducto, signal),
    enabled: Number.isSafeInteger(idSubProducto) && idSubProducto > 0,
    retry: (intentos, error) => !reglasSinHabilitar(toApiError(error)) && intentos < 1,
  })
}

/** Deja la solicitud en la cola de aprobaciones: la regla no cambia hasta que otra persona la aprueba */
export function useSolicitarReglaCalendario(idSubProducto: number) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (regla: ReglaCalendarioNueva) => solicitarReglaCalendario(idSubProducto, regla),
    onSuccess: () =>
      Promise.all([
        cliente.invalidateQueries({ queryKey: ['productos'] }),
        cliente.invalidateQueries({ queryKey: ['aprobaciones'] }),
      ]),
  })
}
