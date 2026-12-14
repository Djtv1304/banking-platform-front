import { z } from 'zod'

/*
 * E2-04 · Tipos de asiento y conceptos contables (tipos_conceptos_api.py del backend).
 * Los tipos los entrega el software: no tienen alta ni baja. Los conceptos se crean y se editan,
 * pero no se eliminan: se desactivan.
 */

const BASE = '/api/v1/contabilidad'

export const TIPOS_CONCEPTOS_ENDPOINTS = {
  tipos: `${BASE}/tipos-asiento`,
  tipo: (id: number) => `${BASE}/tipos-asiento/${id}`,
  conceptos: `${BASE}/conceptos`,
  concepto: (id: number) => `${BASE}/conceptos/${id}`,
} as const

const estadoCatalogo = z.enum(['Activo', 'Inactivo'])
export type EstadoCatalogo = z.infer<typeof estadoCatalogo>

export const tipoAsientoSchema = z.object({
  idTipoAsiento: z.number().int().positive(),
  codigo: z.string(),
  nombre: z.string(),
  descripcion: z.string(),
  esManual: z.boolean(),
  /** null mientras el tipo no tenga un módulo asignado */
  modulo: z.string().nullable(),
  /** Por ahora el backend sólo lo guarda: todo asiento manual pasa por aprobación */
  requiereAprobacion: z.boolean(),
  tienePlantillaVigente: z.boolean(),
  estado: estadoCatalogo,
})

export const conceptoContableSchema = z.object({
  idConceptoContable: z.number().int().positive(),
  codigo: z.string(),
  detalle: z.string(),
  estado: estadoCatalogo,
  tieneAsientos: z.boolean(),
})

export type TipoAsiento = z.infer<typeof tipoAsientoSchema>
export type ConceptoContable = z.infer<typeof conceptoContableSchema>

/** PATCH: al menos un campo */
export type CambiosTipoAsiento = Partial<Pick<TipoAsiento, 'nombre' | 'descripcion' | 'estado'>>
export type CambiosConcepto = Partial<Pick<ConceptoContable, 'detalle' | 'estado'>>
export type ConceptoNuevo = Pick<ConceptoContable, 'codigo' | 'detalle'>
