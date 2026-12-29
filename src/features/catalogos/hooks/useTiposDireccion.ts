import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const tiposDireccionSchema = z.array(z.object({
  codigo: z.string().min(1).max(20),
  nombre: z.string().min(1),
  estado: z.enum(['A', 'I']),
}))

export async function getTiposDireccion(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>('/api/v1/catalogos/tipos-direccion', { signal })
  const resultado = tiposDireccionSchema.safeParse(data)
  if (!resultado.success) {
    throw new ApiError('No pudimos leer los tipos de dirección.', 502, 'respuesta_invalida')
  }
  return resultado.data
}

export function useTiposDireccion() {
  const consulta = useQuery({
    queryKey: ['catalogos', 'tipos-direccion'],
    queryFn: ({ signal }) => getTiposDireccion(signal),
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnMount: 'always',
    retry: false,
  })
  return { ...consulta, data: consulta.data ?? [] }
}
