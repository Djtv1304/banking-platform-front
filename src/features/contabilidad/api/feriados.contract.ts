import { z } from 'zod'

/*
 * Feriados nacionales y locales (E1-11, E4-05 y PAR-I03 en el backend) en camelCase.
 *
 * - GET    /parametros/feriados?anio=     → feriados (nacionales y locales) cuyo rango toca el año.
 * - POST   /parametros/feriados           → 201 Feriado: nacional, o local si lleva `idCiudad`.
 * - PATCH  /parametros/feriados/{id}      → 200 Feriado: solo los campos que cambian.
 * - DELETE /parametros/feriados/{id}      → 204: desmarca sus días y borra el feriado.
 *
 * Roles CONTADOR, ADMIN y SUPERVISOR; las escrituras exigen además la agencia Matriz. Uno nacional es común a
 * todas las cooperativas: lo escribe un administrador de plataforma y queda en todas o en ninguna (409
 * OTRA_COOPERATIVA_LO_IMPIDE, con el nombre de la que lo impide en el mensaje). Solo un feriado nacional mueve el calendario contable (EsDiaContable): uno local cuenta para los vencimientos y la caja
 * de las agencias de su ciudad. Un feriado no pasa de nacional a local ni al revés.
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
  /** Solo en los locales: la ciudad donde se descansa */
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
  /** Con ciudad, el feriado es local */
  idCiudad?: number
}

/** Cuerpo del PATCH: solo lo que cambia; `null` en el traslado lo quita */
export interface FeriadoParche {
  nombre?: string
  fechaDesde?: string
  fechaHasta?: string
  fechaOriginal?: string | null
  motivoTraslado?: string | null
  /** Solo en un feriado local: lo pasa a otra ciudad */
  idCiudad?: number
}
