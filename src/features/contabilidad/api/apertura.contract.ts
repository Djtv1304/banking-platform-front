import { z } from 'zod'

/*
 * E4-08 (#386) · Inicio de la contabilidad (apertura.py del backend).
 *
 * - GET  /contabilidad/apertura               → EstadoApertura (CONTADOR, AUDITOR, ADMIN y SUPERVISOR)
 * - POST /contabilidad/apertura/confirmacion  → 204, sin cuerpo (CONTADOR, ADMIN y SUPERVISOR)
 *   409 APERTURA_YA_REGISTRADA o APERTURA_YA_CONFIRMADA
 *
 * Mientras `requerida` sea true, las operaciones de dinero responden 409 APERTURA_REQUERIDA.
 */

const BASE = '/api/v1/contabilidad/apertura'

export const APERTURA_ENDPOINTS = {
  estado: BASE,
  confirmacion: `${BASE}/confirmacion`,
} as const

export const estadoAperturaSchema = z.object({
  asientoRegistrado: z.boolean(),
  inicioConfirmado: z.boolean(),
  requerida: z.boolean(),
})

export type EstadoApertura = z.infer<typeof estadoAperturaSchema>
