import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const BASE = '/api/v1/catalogos/geografia/importaciones'
const revisionSchema = z.object({
  idImportacion: z.number().int().positive(),
  filas: z.array(z.object({
    fila: z.number().int().positive(),
    codigo: z.string(),
    nombre: z.string(),
    edicion: z.string(),
    desde: z.string(),
    hasta: z.string(),
    error: z.string().nullable(),
  })).min(1),
})
const aplicadaSchema = z.object({ filasAplicadas: z.number().int().positive() })

function leer<T extends z.ZodType>(schema: T, data: unknown, status: number): z.infer<T> {
  const respuesta = schema.safeParse(data)
  if (!respuesta.success) {
    throw new ApiError('No se pudo leer el resultado de la carga geográfica.', status, 'respuesta_invalida')
  }
  return respuesta.data
}

export async function revisarGeografia(archivo: File) {
  const { data, status } = await apiClient.post<unknown>(BASE, archivo, {
    headers: { 'Content-Type': 'text/csv', 'X-Nombre-Archivo': archivo.name },
  })
  return leer(revisionSchema, data, status)
}

export async function publicarGeografia(idImportacion: number) {
  const { data, status } = await apiClient.post<unknown>(`${BASE}/${idImportacion}/aplicar`)
  return leer(aplicadaSchema, data, status)
}
