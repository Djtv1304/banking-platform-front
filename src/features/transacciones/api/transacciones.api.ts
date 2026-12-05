import type { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'
import { paginaTransaccionesSchema, TRANSACCIONES_ENDPOINTS, transaccionSchema } from '@/features/transacciones/api/transacciones.contract'

async function leer<T extends z.ZodType>(url: string, schema: T, params?: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(url, { params, signal })
  const leido = schema.safeParse(data)
  if (!leido.success) throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  return leido.data as z.output<T>
}

/** TRX-01 · `params` ya trae las fechas obligatorias, la paginación y solo los filtros con valor */
export const listarTransacciones = (params: Record<string, string>, signal?: AbortSignal) =>
  leer(TRANSACCIONES_ENDPOINTS.lista, paginaTransaccionesSchema, params, signal)

/** TRX-02 · Fuera del alcance del usuario el backend responde 404, igual que si no existiera */
export const obtenerTransaccion = (idTransaccion: number, signal?: AbortSignal) =>
  leer(TRANSACCIONES_ENDPOINTS.detalle(idTransaccion), transaccionSchema, undefined, signal)
