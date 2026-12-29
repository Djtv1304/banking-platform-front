import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const ruta = '/api/v1/catalogos/ciiu/importaciones'

const revisionSchema = z.object({
  idImportacion: z.number().int().positive(),
  filas: z.array(z.object({
    fila: z.number().int().positive(),
    Codigo: z.string(),
    Descripcion: z.string(),
    Seccion: z.string(),
    Version: z.string(),
    Desde: z.string(),
    Hasta: z.string(),
    error: z.string().nullable(),
  })).min(1),
})

const aplicadaSchema = z.object({ filasAplicadas: z.number().int().positive() })

function leer<T extends z.ZodType>(schema: T, data: unknown, status: number): z.infer<T> {
  const resultado = schema.safeParse(data)
  if (!resultado.success) {
    throw new ApiError('No se pudo leer la respuesta de la importación CIIU.', status, 'respuesta_invalida')
  }
  return resultado.data
}

export async function prepararCargaCiiu(archivo: File) {
  const { data, status } = await apiClient.post<unknown>(ruta, archivo, {
    headers: { 'Content-Type': 'text/csv', 'X-Nombre-Archivo': archivo.name },
  })
  return leer(revisionSchema, data, status)
}

export async function aplicarCargaCiiu(id: number) {
  const { data, status } = await apiClient.post<unknown>(`${ruta}/${id}/aplicar`)
  return leer(aplicadaSchema, data, status)
}
