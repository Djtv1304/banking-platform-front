import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { apiClient } from '@/shared/api'

const ruta = '/api/v1/catalogos/tipos-relacion-cliente'

export function useTiposRelacion(enabled: boolean) {
  return useQuery({
    queryKey: ['catalogos', 'tipos-relacion-cliente', 'seleccionables'],
    enabled,
    refetchOnMount: 'always',
    refetchInterval: 60_000,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get(ruta, { signal })
      return z.array(z.string()).parse(data)
    },
  })
}
