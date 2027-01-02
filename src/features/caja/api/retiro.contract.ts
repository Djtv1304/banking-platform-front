import { z } from 'zod'

import { piezaDotacionSchema, type PiezaDotacion } from '@/features/caja/api/caja.contract'

/*
 * E7-04 · CAJ-11 POST /caja/jornadas/{idJornada}/retiros (solo CAJERO, origin/develop de Banking-Platform):
 * 201 comprobante, 202 solicitud de segunda persona. Quien retira es el titular o un autorizado vigente,
 * identificado por su cliente y por el documento que el cajero revisó; un tercero no retira.
 */
export interface DatosRetiro {
  idCuenta: number
  monto: number
  desglose: PiezaDotacion[]
  idClientePresentante: number
  tipoDocumentoVerificado: string
  numeroDocumentoVerificado: string
  /** E7-10 · Paga en efectivo la redención aprobada de una cuenta de certificados */
  idRedencion?: number
  /** PAR-I04 · Tipo de transacción propio de la cooperativa; sin él, la operación es la normal */
  codigoTipoPropio?: string
}

export interface Retiro extends DatosRetiro {
  registroUnico: string
}

export const prevalidacionRetiroSchema = z.object({
  tipo: z.literal('Retiro'),
  monto: z.number().positive(),
  comision: z.number().nonnegative(),
  /** Monto más comisión: lo que se descuenta de la cuenta */
  total: z.number().positive(),
  requiereAutorizacion: z.boolean(),
  saldoDisponible: z.number().nullish(),
})

export const comprobanteRetiroSchema = z.object({
  idTransaccion: z.number().int().positive(),
  numeroComprobante: z.string().min(1),
  nombreTipoPropio: z.string().nullish(),
  estado: z.literal('Completada'),
  monto: z.number().positive().nullish(),
  comision: z.number().nonnegative().nullish(),
  saldoDisponible: z.number().nullish(),
  denominaciones: z.array(piezaDotacionSchema).nullish(),
  fechaHoraSistema: z.string().nullish(),
})

export type PrevalidacionRetiro = z.infer<typeof prevalidacionRetiroSchema>
export type ComprobanteRetiro = z.infer<typeof comprobanteRetiroSchema>
