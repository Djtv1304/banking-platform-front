import { z } from 'zod'

/*
 * Feriados nacionales (E1-11 en el backend, se gestionan desde E4-05) en camelCase.
 *
 * - GET    /parametros/feriados?anio=     → feriados (nacionales y locales) cuyo rango toca el año.
 * - POST   /parametros/feriados           → 201 Feriado: registra un feriado nacional y marca sus días.
 * - PATCH  /parametros/feriados/{id}      → 200 Feriado: solo los campos que cambian.
 * - DELETE /parametros/feriados/{id}      → 204: desmarca sus días y borra el feriado.
 *
 * Roles CONTADOR, ADMIN y SUPERVISOR; las escrituras exigen además la agencia Matriz. Registrar,
 * cambiar o borrar un feriado mueve el calendario contable (EsDiaContable).
 */

const BASE = '/api/v1/parametros/feriados'

export const FERIADOS_ENDPOINTS = {
  lista: BASE,
  feriado: (id: number) => `${BASE}/${id}`,
} as const

export const feriadoSchema = z.object({
  idFeriado: z.number(),
  nombre: z.string(),
  /** Descanso efectivo, `YYYY-MM-DD` */
  fechaDesde: z.iso.date(),
  fechaHasta: z.iso.date(),
  /** Si se trasladó, el día en que caía */
  fechaOriginal: z.iso.date().nullable(),
  esTrasladado: z.boolean(),
  motivoTraslado: z.string().nullable(),
  festivaNacional: z.boolean(),
  idCiudad: z.number().nullable(),
})

export const feriadosSchema = z.array(feriadoSchema)

export type Feriado = z.infer<typeof feriadoSchema>

/** Cuerpo del POST */
export interface FeriadoEntrada {
  nombre: string
  fechaDesde: string
  fechaHasta: string
  fechaOriginal?: string
  motivoTraslado?: string
}

/** Cuerpo del PATCH: solo lo que cambia; `null` en el traslado lo quita */
export interface FeriadoParche {
  nombre?: string
  fechaDesde?: string
  fechaHasta?: string
  fechaOriginal?: string | null
  motivoTraslado?: string | null
}
