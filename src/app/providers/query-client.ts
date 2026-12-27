import { QueryClient } from '@tanstack/react-query'

import { toApiError } from '@/shared/api'

/** Un segundo intento sólo si pudo ser un corte: un 4xx se repetiría igual y un tiempo agotado haría esperar el doble. */
export function reintentarConsulta(fallos: number, error: Error) {
  const { status, code } = toApiError(error)
  return fallos < 1 && code !== 'tiempo_agotado' && (status === null || status >= 500)
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: reintentarConsulta,
      refetchOnWindowFocus: false,
      // Sin conexión falla enseguida y se ve el error, en vez de quedarse cargando
      networkMode: 'always',
      refetchOnReconnect: true,
    },
    mutations: {
      // Nunca reintentar mutaciones automáticamente (login, transferencias…)
      retry: false,
      // Por defecto TanStack las pausa sin conexión y las envía solas al volver, cuando el usuario ya no lo espera
      networkMode: 'always',
    },
  },
})
