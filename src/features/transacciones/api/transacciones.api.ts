import type { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'
import { paginaTransaccionesSchema, TRANSACCIONES_ENDPOINTS, transaccionDetalleSchema, transaccionSchema, type ReversoBody, type Transaccion } from '@/features/transacciones/api/transacciones.contract'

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

/**
 * TRX-03 del pago de crédito (E9-09): el supervisor lo reversa al instante y recibe el espejo (201). Las operaciones
 * de ventanilla se piden para aprobación desde `features/caja` (E7-08).
 * Si el reverso quedó registrado pero la respuesta no se puede leer, el espejo es null: no se repite y la lista se refresca.
 */
export async function reversarTransaccion(idTransaccion: number, body: ReversoBody): Promise<Transaccion | null> {
  const { data } = await apiClient.post<unknown>(TRANSACCIONES_ENDPOINTS.reverso(idTransaccion), body)
  const espejo = transaccionSchema.safeParse(data)
  return espejo.success ? espejo.data : null
}
