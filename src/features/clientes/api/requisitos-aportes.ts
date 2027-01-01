import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

/** GET /clientes/{id}/requisitos-aportes · productos que hoy no puede pedir por sus aportes */
const schema = z.array(z.object({
  idSubProducto: z.number().int().positive(),
  nombre: z.string(),
  motivos: z.array(z.object({ codigo: z.string(), detalle: z.string() })),
}))

export const requisitosAportesKey = (idCliente: number) => ['clientes', 'requisitos-aportes', idCliente] as const

export async function consultarRequisitosAportes(idCliente: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`/api/v1/clientes/${idCliente}/requisitos-aportes`, { signal })
  const resultado = schema.safeParse(data)
  if (!resultado.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return resultado.data
}
