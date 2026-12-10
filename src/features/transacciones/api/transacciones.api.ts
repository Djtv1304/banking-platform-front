import type { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'
import { paginaTransaccionesSchema, reversoSolicitadoSchema, TRANSACCIONES_ENDPOINTS, transaccionDetalleSchema, transaccionSchema, type ReversoBody, type Transaccion } from '@/features/transacciones/api/transacciones.contract'

async function leer<T extends z.ZodType>(url: string, schema: T, params?: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(url, { params, signal })
  const leido = schema.safeParse(data)
  if (!leido.success) throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  return leido.data as z.output<T>
}

/** TRX-01 · `params` ya trae las fechas obligatorias, la paginación y solo los filtros con valor */
export const listarTransacciones = (params: Record<string, string>, signal?: AbortSignal) =>
  leer(TRANSACCIONES_ENDPOINTS.lista, paginaTransaccionesSchema, params, signal)

/** TRX-02 · Con el detalle ampliado de E7-12. Fuera del alcance del usuario el backend responde 404, igual que si no existiera */
export const obtenerTransaccion = (idTransaccion: number, signal?: AbortSignal) =>
  leer(TRANSACCIONES_ENDPOINTS.detalle(idTransaccion), transaccionDetalleSchema, undefined, signal)

export type ResultadoReverso = { tipo: 'aplicado'; espejo: Transaccion | null } | { tipo: 'solicitado'; idSolicitud: number }

/**
 * TRX-03 · Hoy develop lo aplica y devuelve el espejo (201); con E7-08 queda como solicitud pendiente (202).
 * Si el reverso quedó registrado pero la respuesta no se puede leer, el espejo es null: no se repite y la lista se refresca.
 */
export async function reversarTransaccion(idTransaccion: number, body: ReversoBody): Promise<ResultadoReverso> {
  const { data } = await apiClient.post<unknown>(TRANSACCIONES_ENDPOINTS.reverso(idTransaccion), body)
  const solicitud = reversoSolicitadoSchema.safeParse(data)
  if (solicitud.success) return { tipo: 'solicitado', idSolicitud: solicitud.data.idSolicitud }
  const espejo = transaccionSchema.safeParse(data)
  return { tipo: 'aplicado', espejo: espejo.success ? espejo.data : null }
}
