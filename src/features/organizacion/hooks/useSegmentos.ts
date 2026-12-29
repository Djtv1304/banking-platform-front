import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ENTIDAD_KEY, listarSegmentos, registrarSegmento, type SegmentoVigencia } from '@/features/organizacion/api/entidad'
import { fechaEcuador } from '@/shared/lib'

const CLAVE = ['organizacion', 'segmentos'] as const

export function useSegmentos(activo: boolean) {
  return useQuery({ queryKey: CLAVE, queryFn: ({ signal }) => listarSegmentos(signal), enabled: activo, retry: false })
}

/** El que rige hoy; sin historial que cubra la fecha vale el de la ficha */
export function segmentoVigente(historial: SegmentoVigencia[] | undefined, hoy = fechaEcuador()) {
  return historial?.find((v) => v.vigenteDesde <= hoy && (v.vigenteHasta === null || v.vigenteHasta >= hoy))?.segmento
}

export function useRegistrarSegmento() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: registrarSegmento,
    retry: false,
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: CLAVE }), client.invalidateQueries({ queryKey: ENTIDAD_KEY })]),
  })
}
