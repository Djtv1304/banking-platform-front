import { z } from 'zod'

/*
 * PAR-I06 · Organigrama, cargos con vigencia, ocupaciones y encargos temporales (/organizacion).
 * Consulta: ADMIN, SUPERVISOR y AUDITOR; escrituras: ADMIN; avisos de fin: cualquier rol (solo los propios).
 * El organigrama solo trae unidades activas y los cargos y ocupaciones vigentes a la fecha pedida.
 */

const BASE = '/api/v1/organizacion'

export const ORGANIGRAMA_ENDPOINTS = {
  organigrama: `${BASE}/organigrama`,
  unidades: `${BASE}/unidades`,
  unidad: (id: number) => `${BASE}/unidades/${id}`,
  cargos: `${BASE}/cargos`,
  cargo: (id: number) => `${BASE}/cargos/${id}`,
  ocupaciones: `${BASE}/ocupaciones`,
  ocupacion: (id: number) => `${BASE}/ocupaciones/${id}`,
  encargos: `${BASE}/encargos`,
  revocar: (id: number) => `${BASE}/encargos/${id}/revocar`,
  avisos: `${BASE}/encargos/avisos`,
} as const

const id = z.number().int().positive()
const fecha = z.iso.date()

export const unidadSchema = z.object({
  idUnidad: id, codigo: z.string(), nombre: z.string(), idUnidadSuperior: id.nullable(), estado: z.enum(['A', 'I']),
})

export const ocupanteSchema = z.object({ idOcupacion: id, usuarioId: id, nombre: z.string(), desde: fecha, hasta: fecha.nullable() })

export const cargoSchema = z.object({
  idCargo: id, idUnidad: id, codigo: z.string(), nombre: z.string(), funciones: z.string(), responsabilidades: z.string(),
  perfilRequerido: z.string(), esCritico: z.boolean(), idCargoSubrogante: id.nullable(),
  vigenciaDesde: fecha, vigenciaHasta: fecha.nullable(), ocupantes: z.array(ocupanteSchema),
})

export const organigramaSchema = z.object({ fecha, unidades: z.array(unidadSchema), cargos: z.array(cargoSchema) })

export const ocupacionSchema = z.object({ idOcupacion: id, idCargo: id, usuarioId: id, desde: fecha, hasta: fecha.nullable() })

export const encargoSchema = z.object({
  idEncargo: id, idDelegante: id, delegante: z.string(), idSustituto: id, sustituto: z.string(),
  desde: fecha, hasta: fecha, motivo: z.string(), estado: z.enum(['Programado', 'Vigente', 'Terminado', 'Revocado']),
})

export type Unidad = z.infer<typeof unidadSchema>
export type Cargo = z.infer<typeof cargoSchema>
export type Ocupante = z.infer<typeof ocupanteSchema>
export type Organigrama = z.infer<typeof organigramaSchema>
export type Encargo = z.infer<typeof encargoSchema>

export interface UnidadCambio { nombre: string; idUnidadSuperior: number | null; estado: 'A' | 'I' }
export interface UnidadAlta extends UnidadCambio { codigo: string }
export interface CargoCambio {
  idUnidad: number; nombre: string; funciones: string; responsabilidades: string; perfilRequerido: string
  esCritico: boolean; idCargoSubrogante: number | null; vigenciaDesde: string; vigenciaHasta: string | null
}
export interface CargoAlta extends CargoCambio { codigo: string }
export interface OcupacionAlta { idCargo: number; usuarioId: number; desde: string; hasta: string | null }
export interface EncargoAlta { idDelegante: number; idSustituto: number; desde: string; hasta: string; motivo: string }
