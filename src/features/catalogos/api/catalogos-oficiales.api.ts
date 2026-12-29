import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const base = '/api/v1/catalogos/oficiales'
const edicion = z.object({
  catalogo: z.string(),
  version: z.string(),
  fuente: z.string(),
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullable(),
})
const valor = z.object({ codigo: z.string(), nombre: z.string(), padre: z.string().nullable() })
const pagina = z.object({ valores: z.array(valor), siguiente: z.string().nullable() })
const revision = z.object({
  idImportacion: z.number().int().positive(),
  edicion,
  filas: z.array(valor.extend({ fila: z.number().int().positive(), error: z.string().nullable() })),
})

function leer<T extends z.ZodType>(esquema: T, data: unknown, status: number): z.infer<T> {
  const salida = esquema.safeParse(data)
  if (!salida.success) throw new ApiError('La respuesta del catálogo oficial no es válida.', status, 'respuesta_invalida')
  return salida.data
}

export async function listarOficiales(signal: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(base, { signal })
  return leer(z.array(z.string()), data, status)
}

export async function listarEdiciones(catalogo: string, signal: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`${base}/${encodeURIComponent(catalogo)}/ediciones`, { signal })
  return leer(z.array(edicion), data, status)
}

export async function listarValoresOficiales(catalogo: string, params: {
  version?: string
  despues?: string
  buscar?: string
}, signal: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`${base}/${encodeURIComponent(catalogo)}/valores`, { params, signal })
  return leer(pagina, data, status)
}

export async function revisarOficial({ catalogo, version, fuente, desde, archivo }: {
  catalogo: string
  version: string
  fuente: string
  desde: string
  archivo: File
}) {
  const { data, status } = await apiClient.post<unknown>(`${base}/${encodeURIComponent(catalogo)}/importaciones`, archivo, {
    headers: {
      'Content-Type': 'text/csv',
      'X-Nombre-Archivo': archivo.name,
      'X-Version': version,
      'X-Fuente': fuente,
      'X-Vigencia-Desde': desde,
    },
  })
  return leer(revision, data, status)
}

export async function publicarOficial(idImportacion: number) {
  const { data, status } = await apiClient.post<unknown>(`${base}/importaciones/${idImportacion}/aplicar`)
  return leer(z.object({ filasAplicadas: z.number().int().positive() }), data, status)
}
