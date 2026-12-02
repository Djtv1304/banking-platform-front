import { z } from 'zod'

/*
 * E4-06 · Cierre diario (CON-07 en el backend), en camelCase.
 *
 * - GET  /contabilidad/cierres-diarios/pendiente → el día que toca cerrar y sus verificaciones, sin escribir nada.
 * - POST /contabilidad/cierres-diarios {fecha}    → 201: el día queda CERRADO y ya no admite asientos (409 DIA_CERRADO).
 *
 * Roles CONTADOR, ADMIN y SUPERVISOR, desde la agencia Matriz; el POST exige además el vínculo institucional.
 */

const BASE = '/api/v1/contabilidad/cierres-diarios'

export const CIERRE_DIARIO_ENDPOINTS = {
  pendiente: `${BASE}/pendiente`,
  cerrar: BASE,
} as const

export const pasoCierreSchema = z.object({
  /** TRANSACCIONES_SIN_ASIENTO, JORNADAS_ABIERTAS, ASIENTOS_SIN_CONTABILIZAR, RETENIDOS o CUADRE_DEL_DIA */
  codigo: z.string(),
  nombre: z.string(),
  /** NO_DISPONIBLE: la verificación no se puede correr en esta base; se informa y no bloquea */
  estado: z.enum(['OK', 'FALLIDO', 'NO_DISPONIBLE']),
  cantidad: z.number().nullable(),
  detalle: z.string(),
})

export const cierrePendienteSchema = z.object({
  /** `null` si todos los días contables anteriores al vigente ya están cerrados */
  fecha: z.iso.date().nullable(),
  idFechaContable: z.number().nullable(),
  /** Nunca se ha cerrado un día: se propone el último día contable anterior al vigente */
  primerCierre: z.boolean(),
  ultimoCerrado: z.iso.date().nullable(),
  puedeCerrar: z.boolean(),
  pasos: z.array(pasoCierreSchema),
})

export const cierreDiarioSchema = z.object({
  idFechaContable: z.number(),
  fecha: z.iso.date(),
  estado: z.literal('CERRADO'),
  fechaCierre: z.string(),
  numeroAsientos: z.number(),
  totalDebitos: z.number(),
  totalCreditos: z.number(),
  pasos: z.array(pasoCierreSchema),
})

export type PasoCierre = z.infer<typeof pasoCierreSchema>
export type CierrePendiente = z.infer<typeof cierrePendienteSchema>
export type CierreDiario = z.infer<typeof cierreDiarioSchema>
