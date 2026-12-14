import { z } from 'zod'

import { pasoCierreSchema } from '@/features/contabilidad/api/cierre-diario.contract'
import type { Mes } from '@/features/contabilidad/lib/mes-contable'

/*
 * E4-07 · Cierre mensual (CON-10 en el backend), en camelCase.
 *
 * - GET  /contabilidad/periodos/{anio}/{mes}/cierre → estado del mes, verificaciones y solicitud en curso.
 * - POST /contabilidad/periodos/{anio}/{mes}/cierre → 202: queda pendiente hasta que otra persona lo apruebe.
 *
 * Roles CONTADOR, ADMIN y SUPERVISOR, desde la agencia Matriz. Un mes cerrado no se reabre.
 */

export const cierreMensualEndpoint = ({ anio, mes }: Mes) => `/api/v1/contabilidad/periodos/${anio}/${mes}/cierre`

export const cierreMensualSchema = z.object({
  anio: z.number(),
  mes: z.number(),
  estado: z.enum(['ABIERTO', 'CERRADO']),
  /** Hora de Ecuador sin zona: se muestra su fecha tal como llega */
  fechaCierre: z.string().nullable(),
  puedeSolicitar: z.boolean(),
  /** Vacío si el mes ya está cerrado */
  pasos: z.array(pasoCierreSchema),
  solicitud: z.object({ idSolicitud: z.number(), estado: z.string(), fechaSolicitud: z.string() }).nullable(),
})

export type CierreMensual = z.infer<typeof cierreMensualSchema>
