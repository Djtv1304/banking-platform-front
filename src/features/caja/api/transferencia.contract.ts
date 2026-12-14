import { z } from 'zod'

import type { Retiro } from '@/features/caja/api/retiro.contract'

export const PERMISO_TRANSFERIR = 'caj-transferir'
export const cuentaDestinoSchema = z.object({ titularEnmascarado: z.string().min(1) })
export type Transferencia = Omit<Retiro, 'desglose'> & { numeroCuentaDestino: string }
