import { z } from 'zod'

import type { DeclaracionAlta } from '@/features/organizacion/api/expediente.contract'

/*
 * GOB-I01 · Órganos de gobierno, sus miembros y dignidades (/organizacion/gobierno).
 * Consulta: ADMIN, SUPERVISOR y AUDITOR; escrituras: ADMIN.
 */

const BASE = '/api/v1/organizacion/gobierno'

export const GOBIERNO_ENDPOINTS = {
  gobierno: BASE,
  organos: `${BASE}/organos`,
  miembros: `${BASE}/miembros`,
  registro: (id: number) => `${BASE}/miembros/${id}/registro`,
  cese: (id: number) => `${BASE}/miembros/${id}/cese`,
  anulacion: (id: number) => `${BASE}/miembros/${id}/anulacion`,
  dignidades: (id: number) => `${BASE}/miembros/${id}/dignidades`,
  ceseDignidad: (id: number) => `${BASE}/dignidades/${id}/cese`,
} as const

export const TIPOS_ORGANO = ['AsambleaGeneral', 'ConsejoAdministracion', 'ConsejoVigilancia', 'Gerencia'] as const
/** Valores del contrato; el texto visible lo pone NOMBRE_MODALIDAD. */
const MODALIDAD = { Socios: true, Representantes: true } as const
export type Modalidad = keyof typeof MODALIDAD
export const MODALIDADES = Object.keys(MODALIDAD) as Modalidad[]
export const CARGOS = ['Representante', 'Vocal', 'Gerente', 'GerenteSubrogante', 'Secretario'] as const
export const CALIDADES = ['Principal', 'Suplente'] as const
export const DIGNIDADES = ['Presidente', 'Vicepresidente', 'Secretario'] as const
export const CAUSAS = ['Renuncia', 'Fallecimiento', 'Remocion', 'InasistenciaInjustificada', 'FinPeriodo', 'Otra'] as const
export const ESTADOS_MIEMBRO = ['Vigente', 'EnFuncionesHastaReemplazo', 'PendienteRegistro'] as const

const id = z.number().int().positive()
const fecha = z.iso.date()

export const organoSchema = z.object({
  idOrgano: id, tipo: z.enum(TIPOS_ORGANO), nombre: z.string(), atribuciones: z.string(), modalidadAsamblea: z.enum(MODALIDADES).nullable(),
  principalesEstatuto: z.number().int(), aniosPeriodo: z.number().int(), estado: z.string(), version: z.number().int(),
  // Opcional: la pantalla puede desplegarse antes que el servidor
  antiguedadMinimaAnios: z.number().int().nullable().optional(),
})

export const miembroSchema = z.object({
  // Sin idMiembro solo el secretario que no es vocal: se identifica por su dignidad
  idMiembro: id.nullable(), idDignidad: id.nullable(), idOrgano: id, idCliente: id, nombre: z.string(), cargo: z.enum(CARGOS),
  calidad: z.enum(CALIDADES).nullable(), idPrincipal: id.nullable(), fechaEleccion: fecha.nullable(), fechaRegistro: fecha.nullable(),
  // Igual a fechaRegistro, salvo en quien asume tras un cese: ocupa el cargo antes de su registro en la SEPS
  vigenteDesde: fecha.nullable(), fechaFin: fecha.nullable(), fechaCese: fecha.nullable(), causaCese: z.enum(CAUSAS).nullable(), estado: z.enum(ESTADOS_MIEMBRO),
  dignidad: z.enum(DIGNIDADES).nullable(), completaPeriodo: z.boolean(), version: z.number().int(),
  // Era suplente y ocupa el puesto por el cese de su titular; si no llega, no asumió
  asumio: z.boolean().optional(),
  // null: no se le exige expediente
  expedienteCompleto: z.boolean().nullable().optional(),
})

export const avisoSchema = z.object({
  codigo: z.string(), idOrgano: id.nullable(), idMiembro: id.nullable(), parametros: z.record(z.string(), z.union([z.number(), z.string()])),
})

export const gobiernoSchema = z.object({ fecha, organos: z.array(organoSchema), miembros: z.array(miembroSchema), avisos: z.array(avisoSchema) })
export const altaMiembroSchema = z.object({ miembro: miembroSchema, avisos: z.array(avisoSchema) })
export const anulacionSchema = z.object({ idMiembro: id, avisos: z.array(avisoSchema) })
export const ceseSchema = z.object({ cesado: miembroSchema, asume: miembroSchema.nullable(), avisos: z.array(avisoSchema) })

export type TipoOrgano = (typeof TIPOS_ORGANO)[number]
export type CargoGobierno = (typeof CARGOS)[number]
export type Dignidad = (typeof DIGNIDADES)[number]
export type Organo = z.infer<typeof organoSchema>
export type Miembro = z.infer<typeof miembroSchema>
export type AvisoGobierno = z.infer<typeof avisoSchema>
export type Gobierno = z.infer<typeof gobiernoSchema>

export interface OrganoAlta {
  tipo: TipoOrgano; nombre: string; atribuciones: string; modalidadAsamblea: Modalidad | null
  principalesEstatuto: number; aniosPeriodo: number; antiguedadMinimaAnios?: number
}
export interface MiembroAlta {
  idOrgano: number; idCliente: number; cargo: CargoGobierno; calidad: (typeof CALIDADES)[number] | null; idPrincipal: number | null
  fechaEleccion: string | null; fechaRegistro: string | null; idMiembroOrigen: number | null; completaPeriodo: boolean
  referenciaActa: string | null; esHistorico: boolean; fechaFin?: string; fechaCese?: string | null; referenciaResolucion?: string
  dignidad?: Dignidad
  declaracion?: DeclaracionAlta
}
export interface CeseAlta { fechaCese: string; causa: (typeof CAUSAS)[number]; detalle: string | null; version: number }
export interface DignidadAlta { dignidad: Dignidad; desde: string; referenciaResolucion: string; fechaCapacitacion: string | null; version: number }
