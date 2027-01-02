import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { solicitarMovimiento } from '@/features/usuarios/api/directorio'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { toApiError } from '@/shared/api'

export function useActualizarDirectorio() {
  const cache = useQueryClient()
  return async () => {
    await Promise.all(['usuarios', 'aprobaciones'].map(key => cache.invalidateQueries({ queryKey: [key] })))
  }
}

/** Envía un cambio o una baja a aprobación y bloquea otro movimiento de la misma persona mientras siga en curso */
export function useMovimientoDirectorio<T>(
  usuario: number, seguimiento: SeguimientoDirectorio | undefined, enviar: (datos: T) => ReturnType<typeof solicitarMovimiento>,
) {
  const actualizar = useActualizarDirectorio()
  return useMutation({
    mutationFn: enviar, retry: false,
    onSuccess: async ({ solicitud }) => {
      seguimiento?.registrar(solicitud.idSolicitud, String(usuario))
      await actualizar()
    },
    onError: async error => {
      if (toApiError(error).status === 409) await actualizar()
    },
  })
}
