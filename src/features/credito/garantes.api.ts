import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuthStore } from '@/features/auth'
import { apiClient } from '@/shared/api'

export const rutaGarantes = '/api/v1/creditos/garantes'
export const claveGarantes = ['creditos', 'garantes'] as const
export type Garante = { idGarante: number; nombres: string; apellidos: string | null }
const bienes = z.array(z.object({ idGaranteBien: z.number().int().positive(), tipoBien: z.string() }))
export const claveBienesGarantes = ['creditos', 'bienes-garantes'] as const

export function useGarantes() {
  return useQuery({
    queryKey: claveGarantes,
    queryFn: async ({ signal }) => (await apiClient.get<Garante[]>(rutaGarantes, { signal })).data,
    gcTime: 0,
  })
}

export function useBienesGarante(id: string) {
  const usuario = useAuthStore(s => s.user)
  return useQuery({
    queryKey: [...claveBienesGarantes, usuario?.idOrganizacion, usuario?.idUsuario, id],
    queryFn: async ({ signal }) => bienes.parse((await apiClient.get(`${rutaGarantes}/${encodeURIComponent(id)}/bienes`, { signal })).data),
    enabled: Boolean(id && usuario?.idOrganizacion),
    gcTime: 0,
  })
}
