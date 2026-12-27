import { z } from 'zod'

export const REPORTES_ENDPOINTS = {
  listar: '/api/v1/reportes',
  ejecuciones: '/api/v1/reportes/ejecuciones',
  vista: (codigo: string) => `/api/v1/reportes/${encodeURIComponent(codigo)}/vista`,
  exportacion: (codigo: string) => `/api/v1/reportes/${encodeURIComponent(codigo)}/exportacion`,
} as const

export const tipoColumnaSchema = z.enum(['texto', 'numero', 'fecha'])
export type TipoColumna = z.infer<typeof tipoColumnaSchema>

export const columnaCatalogoSchema = z.object({
  clave: z.string(),
  titulo: z.string(),
  tipo: tipoColumnaSchema,
  total: z.boolean(),
})
export type ColumnaCatalogo = z.infer<typeof columnaCatalogoSchema>

export const tipoFiltroSchema = z.enum(['fecha', 'entero', 'texto', 'opcion'])
export type TipoFiltro = z.infer<typeof tipoFiltroSchema>

export const filtroCatalogoSchema = z.object({
  nombre: z.string(),
  etiqueta: z.string(),
  tipo: tipoFiltroSchema,
  obligatorio: z.boolean(),
  opciones: z.array(z.string()),
})
export type FiltroCatalogo = z.infer<typeof filtroCatalogoSchema>

export const reporteCatalogoSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  modulo: z.string(),
  filtros: z.array(filtroCatalogoSchema),
  columnas: z.array(columnaCatalogoSchema),
  formatos: z.array(z.string()),
  rangoMaximoDias: z.number().int().nonnegative(),
})
export type ReporteCatalogo = z.infer<typeof reporteCatalogoSchema>

export const catalogoReportesSchema = z.array(reporteCatalogoSchema)

export const vistaReporteSchema = z.object({
  items: z.array(z.record(z.string(), z.unknown())),
  totales: z.record(z.string(), z.number()),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
})
export type VistaReporte = z.infer<typeof vistaReporteSchema>

export const ejecucionReporteSchema = z.object({
  idEjecucion: z.number().int(),
  codigo: z.string(),
  usuarioId: z.number().int(),
  idAgencia: z.string().nullable(),
  fechaUtc: z.string(),
  filtros: z.string(),
  filas: z.number().int().nonnegative(),
  formato: z.string(),
  resultado: z.string(),
})
export type EjecucionReporte = z.infer<typeof ejecucionReporteSchema>

export const paginaEjecucionesSchema = z.object({
  items: z.array(ejecucionReporteSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
})

/** Fechas AAAA-MM-DD; vacío = sin filtrar */
export interface EntradaEjecuciones {
  codigo: string
  desde: string
  hasta: string
  page: number
  pageSize: number
}

export type FormatoExportacion = 'CSV' | 'PDF'
export type ValoresFiltros = Record<string, string | number>

export interface EntradaVista {
  codigo: string
  filtros: ValoresFiltros
  page: number
  pageSize: number
}

export interface EntradaExportacion {
  codigo: string
  formato: FormatoExportacion
  filtros: ValoresFiltros
}
