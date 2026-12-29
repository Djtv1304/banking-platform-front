import type { z } from 'zod'

import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import {
  acumuladoRetiroSchema,
  grupoLimiteSchema,
  LIMITES_ENDPOINTS,
  limiteEntradaSchema,
  limiteParcheSchema,
  limiteSchema,
  type LimiteEntrada,
  type LimiteParche,
} from '@/features/parametros/api/limites.contract'

export const SIN_CONFIRMAR_LIMITE = 'sin_confirmar'

function leer<T extends z.ZodType>(schema: T, data: unknown, status: number, codigo = 'respuesta_invalida'): z.infer<T> {
  const r = schema.safeParse(data)
  if (!r.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, codigo)
  return r.data
}

/** E1-11 · Límites globales y de la agencia consultada */
export async function listarLimites(idAgencia: string | null, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(LIMITES_ENDPOINTS.lista, { params: idAgencia ? { idAgencia } : {}, signal })
  return leer(limiteSchema.array(), data, status)
}

export async function consultarAcumuladoRetiro(params: { idCuenta: string; fecha: string; idCliente?: string }) {
  const { data, status } = await apiClient.get<unknown>(LIMITES_ENDPOINTS.acumulado, { params })
  return leer(acumuladoRetiroSchema, data, status)
}

/** E1-11 · Grupos válidos para `grupoId` (E111_GRUPOS_WORKOS); vacío si la institución no tiene ninguno */
export async function listarGruposLimite(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(LIMITES_ENDPOINTS.grupos, { signal })
  return leer(grupoLimiteSchema.array(), data, status)
}

/** Solo un 202 confirma la solicitud; cualquier otra respuesta obliga a consultar Aprobaciones antes de repetir */
function solicitud(data: unknown, status: number) {
  if (status !== 202) throw new ApiError('No pudimos confirmar la solicitud. Consulta Aprobaciones antes de repetir.', status, SIN_CONFIRMAR_LIMITE)
  return leer(aceptadaSchema, data, status, SIN_CONFIRMAR_LIMITE)
}

export async function solicitarLimite(entrada: LimiteEntrada) {
  const { data, status } = await apiClient.post<unknown>(LIMITES_ENDPOINTS.lista, limiteEntradaSchema.parse(entrada))
  return solicitud(data, status)
}

export async function solicitarCambioLimite(idLimite: number, parche: LimiteParche) {
  const { data, status } = await apiClient.patch<unknown>(LIMITES_ENDPOINTS.limite(idLimite), limiteParcheSchema.parse(parche))
  return solicitud(data, status)
}
