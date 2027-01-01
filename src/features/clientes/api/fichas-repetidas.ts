import { z } from 'zod'

import { aceptadaSchema, apiClient } from '@/shared/api'
import { validar } from '@/features/clientes/api/clientes.api'
import { tipoClienteSchema } from '@/features/clientes/api/clientes.contract'

/*
 * CLI-I02 · Una sola ficha por persona.
 *
 * - Antes del alta se consultan las fichas parecidas: solo avisan, no impiden registrar.
 * - Dos fichas se comparan y se pide unirlas; otra persona lo aprueba (202). La ruta lleva la
 *   ficha repetida, que es la que se cierra, y no se puede deshacer.
 */

const BASE = '/api/v1/clientes'

const fichaParecidaSchema = z.object({
  idCliente: z.number(),
  nombre: z.string(),
  identificacion: z.string(),
  estado: z.string(),
  coincidencias: z.array(z.string()),
})
const parecidosSchema = z.object({ fichas: z.array(fichaParecidaSchema) })
export type FichaParecida = z.infer<typeof fichaParecidaSchema>

export interface DatosParecidos {
  nombres: string
  apellidos: string
  fechaNacimiento?: string
  telefonoCelular?: string
  email?: string
}

/** Los datos van en el cuerpo, nunca en la URL (ASVS 14.2.1) */
export async function buscarParecidas(datos: DatosParecidos) {
  const { data, status } = await apiClient.post<unknown>(`${BASE}/validaciones/parecidos`, datos)
  return validar(parecidosSchema, data, status).fichas
}

/** Lo que tiene una ficha, en el orden en que se compara */
export const cantidadesSchema = z.object({
  cuentas: z.number(),
  tarjetas: z.number(),
  creditos: z.number(),
  solicitudes: z.number(),
  garantias: z.number(),
  documentos: z.number(),
  relaciones: z.number(),
  autorizaciones: z.number(),
})
export const CLASES_FICHA = cantidadesSchema.keyof().options

const fichaComparadaSchema = z.object({
  idCliente: z.number(),
  tipoCliente: tipoClienteSchema,
  nombre: z.string(),
  documento: z.string(),
  estado: z.string(),
  idAgenciaRegistro: z.string().nullish(),
  fechaRegistro: z.string(),
  cantidades: cantidadesSchema,
})
const comparacionSchema = z.object({
  repetida: fichaComparadaSchema,
  principal: fichaComparadaSchema,
  estadoResultante: z.string(),
  reevaluarRiesgo: z.boolean(),
  impedimentos: z.array(z.object({ codigo: z.string(), mensaje: z.string() })),
})
export type FichaComparada = z.infer<typeof fichaComparadaSchema>
export type ComparacionFichas = z.infer<typeof comparacionSchema>

export const unionClienteKey = ['clientes', 'union'] as const

export async function compararFichas(idRepetida: number, idPrincipal: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`${BASE}/${idRepetida}/fusion/${idPrincipal}`, { signal })
  return validar(comparacionSchema, data, status)
}

export const MOTIVO_UNION_MAX = 250

export interface UnionFichas {
  idRepetida: number
  idPrincipal: number
  motivo: string
}

/** Devuelve el número de la solicitud: las fichas no cambian hasta que otra persona la apruebe */
export async function solicitarUnion({ idRepetida, idPrincipal, motivo }: UnionFichas) {
  const { data, status } = await apiClient.post<unknown>(`${BASE}/${idRepetida}/fusion`, {
    idClientePrincipal: idPrincipal, motivo,
  })
  return validar(aceptadaSchema, data, status).idSolicitud
}
