import { z } from 'zod'

/*
 * E4-05 · Generación anual del calendario contable. CONTADOR, ADMIN y SUPERVISOR, desde la Matriz.
 * - GET → hasta cuándo hay calendario, qué año sigue y qué impide generarlo.
 * - POST /{anio} → 201; 409 si el año ya existe, no es el que sigue o no tiene feriados nacionales.
 */
const BASE = '/api/v1/contabilidad/calendario'

export const CALENDARIO_ENDPOINTS = {
  estado: BASE,
  generar: (anio: number) => `${BASE}/${anio}`,
} as const

export const calendarioSchema = z.object({
  ultimaFecha: z.iso.date().nullable(),
  siguienteAnio: z.number().int().nullable(),
  feriadosNacionales: z.number().int(),
  /** Código del motivo; uno que la pantalla no conoce también impide generar */
  impedimento: z.string().nullable(),
})
export type CalendarioAnual = z.infer<typeof calendarioSchema>

export const calendarioGeneradoSchema = z.object({
  anio: z.number().int(),
  dias: z.number().int(),
  diasContables: z.number().int(),
  diasFeriados: z.number().int(),
  periodos: z.number().int(),
})
export type CalendarioGenerado = z.infer<typeof calendarioGeneradoSchema>
