import { z } from 'zod'

/*
 * PAR-I03 (#867) · Series de tasas e índices (Backend/app/modules/parametros/series_api.py y series.py).
 * - GET  /parametros/series-indices → Serie[] por nombre, cada una con su último valor; [] si no hay ninguna.
 * - POST /parametros/series-indices SerieNueva → 201 Serie. 409 SERIE_DUPLICADA, u OTRA_COOPERATIVA_LO_IMPIDE si el código
 *   de una oficial ya lo usa otra cooperativa (el mensaje la nombra).
 * - GET  /parametros/series-indices/{codigo}/valores[?desde&hasta&historial&page&pageSize] → página del valor más
 *   reciente al más antiguo. Con `historial` llegan también los que otro reemplazó (`vigente: false`).
 * - POST /parametros/series-indices/{codigo}/valores CargaValores → { registrados, corregidos, sinCambios }. Todo o
 *   nada. Un valor igual al vigente no se repite; uno distinto exige `corregir: true` (409 VALOR_YA_REGISTRADO).
 * - Leen ADMIN, SUPERVISOR y ASESOR. Escribe solo ADMIN desde la Matriz, sin segunda aprobación.
 * - Una serie `oficial` es común a todas las cooperativas: crearla y cargarla exige además el permiso de plataforma.
 * - Un valor no se borra: se corrige, y el anterior queda en el historial. Fechas de 1900 a hoy; un índice es
 *   positivo; hasta 10 enteros y 8 decimales.
 */

const BASE = '/api/v1/parametros/series-indices'
export const SERIES_ENDPOINTS = { lista: BASE, valores: (codigo: string) => `${BASE}/${encodeURIComponent(codigo)}/valores` } as const

export const SERIES_ROLES = { consultar: ['ADMIN', 'SUPERVISOR', 'ASESOR'], editar: ['ADMIN'] } as const

export const UNIDADES_SERIE = ['PORCENTAJE', 'INDICE'] as const
export const PERIODICIDADES_SERIE = ['DIARIA', 'SEMANAL', 'MENSUAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL'] as const
export type UnidadSerie = (typeof UNIDADES_SERIE)[number]
export type PeriodicidadSerie = (typeof PERIODICIDADES_SERIE)[number]

export const MAX_VALORES_CARGA = 400
export const FECHA_MINIMA_SERIE = '1900-01-01'
export const VALORES_POR_PAGINA = 25
/** Tope de `pageSize` del backend */
export const VALORES_POR_PAGINA_MAXIMO = 100

const decimal = z.union([z.string().trim().min(1), z.number()]).transform(Number).pipe(z.number())

export const serieSchema = z.object({
  codigo: z.string().min(1),
  nombre: z.string(),
  unidad: z.enum(UNIDADES_SERIE),
  periodicidad: z.enum(PERIODICIDADES_SERIE),
  fuente: z.string(),
  /** Ausente en un servidor sin series oficiales */
  oficial: z.boolean().default(false),
  ultimaFecha: z.iso.date().nullish(),
  ultimoValor: decimal.nullish(),
})
export type Serie = z.infer<typeof serieSchema>

export const serieNuevaSchema = z.object({
  codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{1,30}$/, 'Usa letras sin tilde, números o guion bajo; hasta 30 caracteres.'),
  nombre: z.string().trim().min(1, 'Completa este campo.').max(120, 'Usa hasta 120 caracteres.'),
  unidad: z.enum(UNIDADES_SERIE, 'Elige una opción.'),
  periodicidad: z.enum(PERIODICIDADES_SERIE, 'Elige una opción.'),
  fuente: z.string().trim().min(1, 'Completa este campo.').max(200, 'Usa hasta 200 caracteres.'),
  oficial: z.boolean().default(false),
})
export type SerieNueva = z.infer<typeof serieNuevaSchema>

export const valorSerieSchema = z.object({
  fecha: z.iso.date(),
  valor: decimal,
  revision: z.number().int().positive(),
  vigente: z.boolean(),
  responsable: z.string(),
  fechaCreacion: z.iso.datetime({ offset: true }),
})
export type ValorSerie = z.infer<typeof valorSerieSchema>

export const paginaValoresSchema = z.object({
  items: valorSerieSchema.array(),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
})

export interface FiltroValores {
  desde?: string
  hasta?: string
  historial?: boolean
  page?: number
  pageSize?: number
}

/** El valor viaja como texto para no perder decimales */
export interface ValorNuevo {
  fecha: string
  valor: string
}

export interface CargaValores {
  valores: readonly ValorNuevo[]
  corregir: boolean
}

export const resultadoCargaSchema = z.object({
  registrados: z.number().int().nonnegative(),
  corregidos: z.number().int().nonnegative(),
  sinCambios: z.number().int().nonnegative(),
})
export type ResultadoCarga = z.infer<typeof resultadoCargaSchema>
