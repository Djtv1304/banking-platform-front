import type { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'
import {
  TIPOS_CONCEPTOS_ENDPOINTS,
  conceptoContableSchema,
  tipoAsientoSchema,
  type CambiosConcepto,
  type CambiosTipoAsiento,
  type ConceptoNuevo,
} from '@/features/contabilidad/api/tipos-conceptos.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

function leer<S extends z.ZodType>(schema: S, { data, status }: { data: unknown; status: number }): z.infer<S> {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

/** Lista completa, con activos e inactivos */
export const listarTiposAsiento = async () =>
  leer(tipoAsientoSchema.array(), await apiClient.get<unknown>(TIPOS_CONCEPTOS_ENDPOINTS.tipos))

export const editarTipoAsiento = async (id: number, cambios: CambiosTipoAsiento) =>
  leer(tipoAsientoSchema, await apiClient.patch<unknown>(TIPOS_CONCEPTOS_ENDPOINTS.tipo(id), cambios))

/** Lista completa, con activos e inactivos */
export const listarConceptos = async () =>
  leer(conceptoContableSchema.array(), await apiClient.get<unknown>(TIPOS_CONCEPTOS_ENDPOINTS.conceptos))

export const crearConcepto = async (concepto: ConceptoNuevo) =>
  leer(conceptoContableSchema, await apiClient.post<unknown>(TIPOS_CONCEPTOS_ENDPOINTS.conceptos, concepto))

export const editarConcepto = async (id: number, cambios: CambiosConcepto) =>
  leer(conceptoContableSchema, await apiClient.patch<unknown>(TIPOS_CONCEPTOS_ENDPOINTS.concepto(id), cambios))
