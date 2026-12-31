import { z } from 'zod'

/** PAR-I08 · Archivos por lotes: quién opera y quién define */
export const LOTES_ROLES: readonly string[] = ['ADMIN', 'ASESOR']

export const TIPOS_COLUMNA = ['TEXTO', 'ENTERO', 'DECIMAL', 'FECHA', 'BOOLEANO'] as const

export const columnaSchema = z.object({ nombre: z.string(), tipo: z.enum(TIPOS_COLUMNA), obligatoria: z.boolean() })

export const definicionSchema = z.object({
  idDefinicion: z.number(),
  codigo: z.string(),
  nombre: z.string(),
  proceso: z.string(),
  sentido: z.enum(['IMPORTAR', 'EXPORTAR']),
  formato: z.enum(['EXCEL', 'XML', 'JSON']),
  columnas: z.array(columnaSchema),
  totalesControl: z.array(z.string()),
})

export const loteSchema = z.object({
  idLote: z.number(),
  idDefinicion: z.number(),
  nombreArchivo: z.string(),
  estado: z.string(),
  totalFilas: z.number(),
  aplicadas: z.number(),
  rechazadas: z.number(),
  creadoEnUtc: z.string(),
})

export const filaSchema = z.object({
  numeroFila: z.number(),
  estado: z.enum(['PENDIENTE', 'APLICADA', 'RECHAZADA']),
  motivo: z.string().nullable(),
  referencia: z.string().nullable(),
  datos: z.record(z.string(), z.unknown()),
})

export const loteDetalleSchema = loteSchema.extend({ filas: z.array(filaSchema) })

export const programacionSchema = z.object({
  idProgramacion: z.number(),
  idDefinicion: z.number(),
  cadaMinutos: z.number().nullable(),
  horaDiaria: z.string().nullable(),
  activa: z.boolean(),
  ultimaEjecucionUtc: z.string().nullable(),
})

export type Definicion = z.infer<typeof definicionSchema>
export type Lote = z.infer<typeof loteSchema>
export type LoteDetalle = z.infer<typeof loteDetalleSchema>
export type Fila = z.infer<typeof filaSchema>
export type DefinicionNueva = Omit<Definicion, 'idDefinicion'>
