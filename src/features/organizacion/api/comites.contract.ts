import { z } from 'zod'

import type { DeclaracionAlta } from '@/features/organizacion/api/expediente.contract'

/*
 * Comités, comisiones y cargos de control (/organizacion/gobierno/comites).
 * Consulta: ADMIN, SUPERVISOR y AUDITOR; escrituras y búsqueda de personal: ADMIN.
 */

const BASE = '/api/v1/organizacion/gobierno'

export const COMITES_ENDPOINTS = {
  comites: `${BASE}/comites`,
  integrantes: (idComite: number) => `${BASE}/comites/${idComite}/integrantes`,
  cese: (id: number) => `${BASE}/integrantes/${id}/cese`,
  anulacion: (id: number) => `${BASE}/integrantes/${id}/anulacion`,
  personal: `${BASE}/personal`,
} as const

export const TIPOS_COMITE = ['Educacion', 'Especial', 'ResolucionConflictos', 'BuenGobierno', 'Elecciones', 'Cumplimiento', 'Riesgos', 'Control'] as const
/** Valores del contrato; el texto visible lo pone NOMBRE_FUNCION. */
const FUNCION = {
  Vocal: true, Socio: true, Legal: true, VocalAdministracion: true, VocalVigilancia: true, Gerente: true, RepresentanteLegal: true, OficialCumplimiento: true,
  Operaciones: true, Tecnica: true, Comercial: true, Riesgos: true, AuditorInterno: true, Secretaria: true, ResponsableLavado: true,
  ResponsableUnidadRiesgos: true, AdministradorRiesgos: true,
} as const
export type Funcion = keyof typeof FUNCION
export const FUNCIONES = Object.keys(FUNCION) as Funcion[]
/** La única función que ocupa siempre un cliente. */
export const FUNCION_CLIENTE = Object.keys({ Socio: true } satisfies Partial<typeof FUNCION>)[0] as Funcion
export const CALIDADES_COMITE = ['Titular', 'Suplente', 'Delegado'] as const
export const PUESTOS_COMITE = ['Presidente', 'Secretario'] as const
export const CARGOS_INCOMPATIBLES = ['Vocal', 'Gerente', 'Representante', 'Empleado'] as const
export const ESTADOS_INTEGRANTE = ['Vigente', 'PeriodoVencido', 'SinCargo'] as const

const id = z.number().int().positive()
const fecha = z.iso.date()

export const comiteSchema = z.object({
  idComite: id, tipo: z.enum(TIPOS_COMITE), nombre: z.string(), aniosPeriodo: z.number().int().nullable(),
  incompatibles: z.array(z.enum(CARGOS_INCOMPATIBLES)), version: z.number().int(),
})

export const integranteSchema = z.object({
  idIntegrante: id, idComite: id,
  // null: no se pudo consultar el nombre
  nombre: z.string().nullable(), esPersonal: z.boolean(), funcion: z.enum(FUNCIONES), calidad: z.enum(CALIDADES_COMITE),
  idTitular: id.nullable(), puesto: z.enum(PUESTOS_COMITE).nullable(), conVoto: z.boolean(), desde: fecha, hasta: fecha.nullable(),
  fechaCese: fecha.nullable(), estado: z.enum(ESTADOS_INTEGRANTE), version: z.number().int(),
  expedienteCompleto: z.boolean().nullable().optional(),
})

// Un código o un parámetro que la pantalla no conoce no invalida el listado
export const avisoComiteSchema = z.object({
  codigo: z.string(), idComite: id.nullable(), idIntegrante: id.nullable(), parametros: z.record(z.string(), z.unknown()),
})

export const comitesSchema = z.object({ fecha, comites: z.array(comiteSchema), integrantes: z.array(integranteSchema), avisos: z.array(avisoComiteSchema) })
export const altaIntegranteSchema = z.object({ integrante: integranteSchema, avisos: z.array(avisoComiteSchema) })
export const anulacionIntegranteSchema = z.object({ idIntegrante: id })
export const personalSchema = z.array(z.object({ idUsuario: id, nombre: z.string() }))

export type TipoComite = (typeof TIPOS_COMITE)[number]
export type CalidadComite = (typeof CALIDADES_COMITE)[number]
export type CargoIncompatible = (typeof CARGOS_INCOMPATIBLES)[number]
export type Comite = z.infer<typeof comiteSchema>
export type Integrante = z.infer<typeof integranteSchema>
export type AvisoComite = z.infer<typeof avisoComiteSchema>
export type Comites = z.infer<typeof comitesSchema>
export type Personal = z.infer<typeof personalSchema>[number]

export interface ComiteAlta { tipo: TipoComite; nombre: string; aniosPeriodo?: number; incompatibles: CargoIncompatible[] }
export interface IntegranteAlta {
  idCliente?: number; idUsuario?: number; funcion: Funcion; calidad: CalidadComite; idTitular?: number
  puesto?: (typeof PUESTOS_COMITE)[number]; desde: string; hasta?: string; referenciaResolucion: string
  declaracion?: DeclaracionAlta
}
export interface SalidaAlta { fechaCese: string; motivo: string; version: number }
