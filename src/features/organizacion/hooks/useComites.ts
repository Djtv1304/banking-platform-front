import { useQuery } from '@tanstack/react-query'

import { buscarPersonal, obtenerComites } from '@/features/organizacion/api/comites.api'
import { GOBIERNO_KEY } from '@/features/organizacion/hooks/useGobierno'

export const MIN_PERSONAL = 2

// Cuelga de GOBIERNO_KEY: cualquier escritura de gobierno (un cese de vocal, por ejemplo) también relee los comités
export const useComites = (fecha: string) =>
  useQuery({ queryKey: [...GOBIERNO_KEY, 'comites', fecha], queryFn: ({ signal }) => obtenerComites(fecha, signal), retry: false })

export const useBuscarPersonal = (q: string, habilitado: boolean) =>
  useQuery({
    queryKey: ['organizacion', 'personal-comites', q],
    queryFn: ({ signal }) => buscarPersonal(q, signal),
    enabled: habilitado && q.length >= MIN_PERSONAL,
    gcTime: 0,
    retry: false,
  })
