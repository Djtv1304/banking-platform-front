import { z } from 'zod'

/*
 * Expediente de miembros e integrantes: papeles, declaración de impedimentos y parentescos (/organizacion/gobierno).
 * Consulta y descarga: ADMIN y AUDITOR; escrituras y preguntas del alta: ADMIN.
 */

const BASE = '/api/v1/organizacion/gobierno'

export type TipoExpediente = 'miembros' | 'integrantes'

export const EXPEDIENTE_ENDPOINTS = {
  expediente: (tipo: TipoExpediente, id: number) => `${BASE}/${tipo}/${id}/expediente`,
  declaraciones: (tipo: TipoExpediente, id: number) => `${BASE}/${tipo}/${id}/declaraciones`,
  parentescos: (tipo: TipoExpediente, id: number) => `${BASE}/${tipo}/${id}/parentescos`,
  anularParentesco: (id: number) => `${BASE}/parentescos/${id}/anulacion`,
  documentos: (tipo: TipoExpediente, id: number) => `${BASE}/${tipo}/${id}/documentos`,
  contenido: (id: number) => `${BASE}/documentos/${id}/contenido`,
  anularDocumento: (id: number) => `${BASE}/documentos/${id}/anulacion`,
  impedimentos: `${BASE}/impedimentos`,
} as const

export const MOTIVOS_DECLARACION = ['Alta', 'Semestral', 'Sobreviniente'] as const
export const VINCULOS = ['Consanguinidad', 'Afinidad', 'Conyuge', 'Conviviente'] as const
export const GRAVEDADES = ['MuyGrave', 'Grave', 'Leve'] as const
export const NIVELES = ['Tercer', 'Cuarto'] as const

const id = z.number().int().positive()

// Las clases y los códigos llegan como texto: uno que la pantalla no conoce se muestra tal cual
export const documentoSchema = z.object({
  idDocumento: id, clase: z.string(), nombre: z.string(), tamanoBytes: z.number(), fecha: z.iso.date(), horas: z.number().nullish(),
  nivel: z.string().nullish(), afin: z.boolean().nullish(), version: z.number().int(),
})

export const expedienteSchema = z.object({
  completo: z.boolean().nullable(),
  faltantes: z.array(z.object({ codigo: z.string(), detalle: z.string().nullish() })),
  noComprobado: z.array(z.string()),
  documentos: z.array(documentoSchema),
  declaracion: z.object({
    fecha: z.string(), motivo: z.string(),
    impedimentos: z.array(z.object({ codigo: z.string(), declarado: z.boolean(), fechaHecho: z.string().nullish(), gravedad: z.string().nullish(), referencia: z.string().nullish() })),
  }).nullable(),
  parentescos: z.array(z.object({
    idParentesco: id, persona: z.string().nullable(), vinculo: z.string(), grado: z.number().int().nullish(), referenciaAutorizacion: z.string().nullish(), version: z.number().int(),
  })),
  codigosImpedimento: z.array(z.string()),
  clasesDocumento: z.array(z.string()),
})

export const codigosSchema = z.array(z.string())

export type Expediente = z.infer<typeof expedienteSchema>
export type Documento = z.infer<typeof documentoSchema>

export interface ImpedimentoAlta { codigo: string; declarado: boolean; fechaHecho?: string; gravedad?: string }
export interface DeclaracionAlta { impedimentos: ImpedimentoAlta[] }
export interface DocumentoAlta { archivo: File; clase: string; fecha: string; horas?: number; nivel?: string; afin?: boolean }
export interface ParentescoAlta { idMiembro?: number; idIntegrante?: number; vinculo: (typeof VINCULOS)[number]; grado?: number; referenciaAutorizacion?: string }
