import { z } from 'zod'

import type { PiezaDotacion } from '@/features/caja/api/caja.contract'

type Depositante =
  | { rol: 'Titular'; idCliente: number }
  | { rol: 'Tercero'; tipoDocumento: string; numeroDocumento: string; nombre: string }

export interface DatosDeposito {
  idCuenta: number
  monto: number
  desglose: PiezaDotacion[]
  depositante: Depositante
  declaracionOrigenFondos?: string
}

export interface Deposito extends DatosDeposito {
  registroUnico: string
}

export interface SeriesDeposito {
  idDenominacion: number
  cantidadDeclarada: number
  series: string[]
}

export const prevalidacionDepositoSchema = z.object({
  tipo: z.literal('Deposito'),
  monto: z.number().positive(),
  comision: z.number().nonnegative(),
  total: z.number().positive(),
  requiereAutorizacion: z.boolean(),
  activaCuenta: z.boolean(),
  denominacionesConSerie: z.array(z.number().int().positive()).nullish(),
})

export const comprobanteDepositoSchema = z.object({
  idTransaccion: z.number().int().positive(),
  numeroComprobante: z.string().min(1),
  estado: z.literal('Completada'),
  monto: z.number().positive().nullish(),
  comision: z.number().nonnegative().nullish(),
  fechaHoraSistema: z.string().nullish(),
  denominacionesConSerie: z.array(z.number().int().positive()).nullish(),
  excedenteLimiteEfectivo: z.number().positive().nullish(),
})

export const solicitudMonetariaSchema = z.object({
  idSolicitud: z.number().int().positive(),
  estado: z.enum(['Pendiente', 'Aprobada', 'Ejecutada', 'Rechazada', 'Cancelada', 'Fallida']),
  comentario: z.string().nullish(),
})

export type ComprobanteDeposito = z.infer<typeof comprobanteDepositoSchema>
export type PrevalidacionDeposito = z.infer<typeof prevalidacionDepositoSchema>
export type SolicitudMonetaria = z.infer<typeof solicitudMonetariaSchema>
