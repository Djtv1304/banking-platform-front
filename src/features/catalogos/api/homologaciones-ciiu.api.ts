import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const base = '/api/v1/catalogos/ciiu/homologaciones'
export const sistemasHomologacionCiiu = ['SEPS', 'BURO', 'RED', 'ASEGURADORA'] as const
const camposHomologacion = {
  sistema: z.enum(sistemasHomologacionCiiu),
  codigoExterno: z.string().trim().min(1),
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullable(),
}

export const altaHomologacionSchema = z.strictObject(camposHomologacion).refine(
  ({ vigenciaDesde, vigenciaHasta }) => vigenciaHasta === null || vigenciaHasta >= vigenciaDesde,
  { path: ['vigenciaHasta'] },
)
const homologacionSchema = z.object({
  idHomologacion: z.number().int().positive(),
  ...camposHomologacion,
})

export type AltaHomologacionCiiu = z.infer<typeof altaHomologacionSchema>

export async function consultarHomologacionesCiiu(idActividad: number, signal?: AbortSignal, anio?: number) {
  const { data, status } = await apiClient.get(`${base}/${idActividad}`, {
    signal,
    ...(anio === undefined ? {} : { params: { anio } }),
  })
  const resultado = homologacionSchema.array().safeParse(data)
  if (!resultado.success) {
    throw new ApiError('Respuesta de homologaciones CIIU inválida.', status, 'respuesta_invalida')
  }
  return resultado.data
}

export async function registrarHomologacionCiiu(idActividad: number, alta: AltaHomologacionCiiu) {
  const { data, status } = await apiClient.post(`${base}/${idActividad}`, altaHomologacionSchema.parse(alta))
  const resultado = homologacionSchema.safeParse(data)
  if (status !== 201 || !resultado.success) {
    throw new ApiError('Respuesta de homologaciones CIIU inválida.', status, 'respuesta_invalida')
  }
  return resultado.data
}
