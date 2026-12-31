import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const BASE = '/api/v1/seguridad/certificaciones/campanas'

const campanaSchema = z.object({
  idCampana: z.number(),
  periodoDesde: z.string(),
  periodoHasta: z.string(),
  venceUtc: z.string(),
  cerradaUtc: z.string().nullable(),
  total: z.number(),
  decididos: z.number(),
})

const accesoSchema = z.object({
  idAcceso: z.number(),
  usuarioId: z.number().nullable(),
  nombre: z.string(),
  codigoAcceso: z.string(),
  ultimoAcceso: z.string().nullable(),
  agencias: z.array(z.string()),
  decision: z.enum(['Confirmar', 'Retirar']).nullable(),
  comentario: z.string().nullable(),
  decididoPor: z.number().nullable(),
  fechaDecisionUtc: z.string().nullable(),
})

const equipoSchema = campanaSchema.pick({ idCampana: true, venceUtc: true, cerradaUtc: true }).extend({
  accesos: z.array(accesoSchema),
})

const creadaSchema = z.object({ idCampana: z.number(), totalAccesos: z.number() })

export type AccesoPorCertificar = z.infer<typeof accesoSchema>
export type EquipoCertificacion = z.infer<typeof equipoSchema>
export type DecisionCertificacion = 'Confirmar' | 'Retirar'
export interface NuevaCampana {
  periodoDesde: string
  periodoHasta: string
  venceUtc: string
  personas: { usuarioId: number; responsableId?: number }[]
}

function leer<T>(esquema: z.ZodType<T>, datos: unknown, estado: number): T {
  const resultado = esquema.safeParse(datos)
  if (!resultado.success) throw new ApiError('La respuesta de certificación no es válida.', estado, 'respuesta_invalida')
  return resultado.data
}

export async function listarCampanas(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(BASE, { signal })
  return leer(z.array(campanaSchema), data, status)
}

export async function consultarCampana(id: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`${BASE}/${id}/accesos`, { signal })
  return leer(equipoSchema, data, status)
}

export async function abrirCampana(campana: NuevaCampana) {
  const { data, status } = await apiClient.post<unknown>(BASE, campana)
  return leer(creadaSchema, data, status)
}

export async function decidirAcceso(campana: number, acceso: number, decision: DecisionCertificacion, comentario: string) {
  const etapa = decision === 'Confirmar' ? 'confirmacion' : 'retiro'
  await apiClient.put(`${BASE}/${campana}/accesos/${acceso}/${etapa}`, { comentario })
}
