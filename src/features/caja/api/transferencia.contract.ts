import { z } from 'zod'

import type { Retiro } from '@/features/caja/api/retiro.contract'

export const PERMISO_TRANSFERIR = 'caj-transferir'
export const cuentaDestinoSchema = z.object({ titularEnmascarado: z.string().min(1) })
/** 202 distinto al de la aprobación: el cliente debe confirmar la transferencia y todavía no se movió dinero */
export const operacionPendienteSchema = z.object({
  idOperacion: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  estado: z.literal('PendienteCliente'),
  /** Hora de Ecuador, con su desfase */
  vence: z.iso.datetime({ offset: true }),
  requiereConfirmacionCliente: z.literal(true),
})

export type OperacionPendiente = z.infer<typeof operacionPendienteSchema>
export type Transferencia = Omit<Retiro, 'desglose'> & { numeroCuentaDestino: string }
