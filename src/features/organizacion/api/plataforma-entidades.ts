import { z } from 'zod'
import { apiClient } from '@/shared/api'
import { esRucValido } from '@/features/clientes/lib/identificacion'

export const PLATAFORMA_ENTIDADES_ENDPOINT = '/api/v1/plataforma/entidades'
export const PLATAFORMA_ENTIDADES_KEY = ['plataforma', 'entidades'] as const
/** La cooperativa que ya opera: no se desactiva y su organización ya está configurada */
export const ID_ENTIDAD_PRINCIPAL = 1

export const entidadPlataformaSchema = z.object({
  idEntidad: z.number().int(),
  nombre: z.string().nullable(),
  ruc: z.string().nullable(),
  estado: z.enum(['A', 'I']),
  organizacionPendiente: z.boolean(),
})
export type EntidadPlataforma = z.infer<typeof entidadPlataformaSchema>

export const entidadPlataformaFormSchema = z.object({
  nombre: z.string().trim().min(1, 'Completa este campo.').max(250, 'Usa hasta 250 caracteres.'),
  ruc: z.string().trim()
    .regex(/^[0-9]{10}001$/, 'El RUC debe tener 13 dígitos y terminar en 001.')
    .refine(esRucValido, 'El RUC no es válido.'),
  estado: z.enum(['A', 'I']),
})
export type EntidadPlataformaForm = z.infer<typeof entidadPlataformaFormSchema>

export async function listarEntidades(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(PLATAFORMA_ENTIDADES_ENDPOINT, { signal })
  return z.array(entidadPlataformaSchema).parse(data)
}

export async function registrarEntidad({ nombre, ruc }: EntidadPlataformaForm) {
  const { data } = await apiClient.post<unknown>(PLATAFORMA_ENTIDADES_ENDPOINT, { nombre, ruc })
  return entidadPlataformaSchema.parse(data)
}

/** Solo lo que cambió respecto de la ficha abierta */
export function cambiosEntidadPlataforma(original: EntidadPlataforma, datos: EntidadPlataformaForm) {
  return Object.fromEntries(
    (['nombre', 'ruc', 'estado'] as const)
      .filter((campo) => datos[campo] !== original[campo])
      .map((campo) => [campo, datos[campo]]),
  )
}

export async function editarEntidadPlataforma(id: number, cambios: Partial<EntidadPlataformaForm>) {
  const { data } = await apiClient.patch<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}`, cambios)
  return entidadPlataformaSchema.parse(data)
}

export async function crearOrganizacionEntidad(id: number) {
  const { data } = await apiClient.post<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/organizacion`)
  return entidadPlataformaSchema.parse(data)
}
