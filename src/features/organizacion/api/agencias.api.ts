import { z } from 'zod'

import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import {
  AGENCIAS_ENDPOINTS,
  agenciaDetalleSchema,
  agenciaEstadoSchema,
  actividadOficinaSchema,
  autorizacionOperacionSchema,
  type AutorizacionOperacion,
  situacionCierreSchema,
  type CierreAgencia,
  type MatrizOficina,
  type TipoAgencia,
  type AgenciaCreate,
  type AgenciaEstadoUpdate,
  type AgenciaUpdate,
} from '@/features/organizacion/api/agencias.contract'

function validar<T>(schema: z.ZodType<T>, data: unknown, status: number) {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return result.data
}

export async function listarAgencias(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(AGENCIAS_ENDPOINTS.lista, { signal })
  return validar(z.array(agenciaDetalleSchema), data, status)
}

export async function obtenerAgencia(idAgencia: string, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(AGENCIAS_ENDPOINTS.agencia(idAgencia), { signal })
  return validar(agenciaDetalleSchema, data, status)
}

export async function crearAgencia(body: AgenciaCreate) {
  const { data, status } = await apiClient.post<unknown>(AGENCIAS_ENDPOINTS.lista, body)
  return validar(agenciaDetalleSchema, data, status)
}

export async function actualizarAgencia(idAgencia: string, body: AgenciaUpdate) {
  const { data, status } = await apiClient.patch<unknown>(AGENCIAS_ENDPOINTS.agencia(idAgencia), body)
  // Cambiar el tipo de una oficina activa queda pendiente de una segunda persona
  if (status === 202) return validar(aceptadaSchema, data, status)
  return validar(agenciaDetalleSchema, data, status)
}

export async function cambiarEstadoAgencia(idAgencia: string, body: AgenciaEstadoUpdate) {
  const { data, status } = await apiClient.patch<unknown>(AGENCIAS_ENDPOINTS.estado(idAgencia), body)
  if (status === 202) return validar(aceptadaSchema, data, status)
  return validar(agenciaEstadoSchema, data, status)
}

export async function restaurarAgencia(idAgencia: string, motivo: string) {
  const { data, status } = await apiClient.post<unknown>(AGENCIAS_ENDPOINTS.restauracion(idAgencia), { motivo })
  return validar(agenciaEstadoSchema, data, status)
}

/** El listado por defecto solo trae activas e inactivas; las cerradas se piden aparte */
export async function listarAgenciasCerradas(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(AGENCIAS_ENDPOINTS.lista, { params: { estado: 'C' }, signal })
  return validar(z.array(agenciaDetalleSchema), data, status)
}

export async function consultarCierre(idAgencia: string, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(AGENCIAS_ENDPOINTS.cierre(idAgencia), { signal })
  return validar(situacionCierreSchema, data, status)
}

export async function reasignarCuentas(idAgencia: string, body: { idAgenciaDestino: string; motivo: string }) {
  const { data, status } = await apiClient.post<unknown>(AGENCIAS_ENDPOINTS.reasignacion(idAgencia), body)
  return validar(aceptadaSchema, data, status)
}

export async function solicitarCierreAgencia(idAgencia: string, body: CierreAgencia) {
  const { data, status } = await apiClient.post<unknown>(AGENCIAS_ENDPOINTS.cierre(idAgencia), body)
  return validar(aceptadaSchema, data, status)
}

export async function listarActividades(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(AGENCIAS_ENDPOINTS.actividades, { signal })
  return validar(z.array(actividadOficinaSchema), data, status)
}

/** Códigos con los que la institución envía transferencias; vacío si no hay */
export async function listarTransaccionesInterbancarias(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(AGENCIAS_ENDPOINTS.interbancarias, { signal })
  return validar(z.array(z.string().min(1)), data, status)
}

export async function listarAutorizaciones(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(AGENCIAS_ENDPOINTS.autorizaciones, { signal })
  return validar(z.array(autorizacionOperacionSchema), data, status)
}

/** No la registra: queda pendiente de otra persona (202, cola de aprobaciones) */
export async function registrarAutorizacion(body: AutorizacionOperacion) {
  const { data, status } = await apiClient.post<unknown>(AGENCIAS_ENDPOINTS.autorizaciones, body)
  return validar(aceptadaSchema, data, status)
}

export async function guardarActividades(tipo: TipoAgencia, body: MatrizOficina) {
  const { data, status } = await apiClient.put<unknown>(AGENCIAS_ENDPOINTS.actividadesTipo(tipo), body)
  return validar(aceptadaSchema, data, status)
}
