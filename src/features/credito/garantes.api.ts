import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'

export const rutaGarantes = '/api/v1/creditos/garantes'
export const claveGarantes = ['creditos', 'garantes'] as const
export type Garante = { idGarante: number; nombres: string; apellidos: string | null }

export function useGarantes() {
  return useQuery({
    queryKey: claveGarantes,
    queryFn: async ({ signal }) => (await apiClient.get<Garante[]>(rutaGarantes, { signal })).data,
    gcTime: 0,
  })
}
