import { z } from 'zod'

import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import type { MotivoAporte } from '@/features/caja/api/certificados.contract'

/** Documento que el cajero revisó; con el del titular o el autorizado el comprobante impreso muestra el saldo (E7-07) */
interface DocumentoRevisado {
  tipoDocumento: string
  numeroDocumento: string
}

/**
 * E7-03 · Quien entrega el efectivo. El titular y el autorizado vigente (E6-01) van por su cliente; el documento
 * es opcional para el titular y obligatorio para el autorizado. El tercero va con su nombre y documento.
 */
export type Depositante =
  | ({ rol: 'Titular'; idCliente: number } & Partial<DocumentoRevisado>)
  | ({ rol: 'Autorizado'; idCliente: number } & DocumentoRevisado)
  | ({ rol: 'Tercero'; nombre: string } & DocumentoRevisado)

export interface DatosDeposito {
  idCuenta: number
  monto: number
  desglose: PiezaDotacion[]
  depositante: Depositante
  declaracionOrigenFondos?: string
  /** PAR-I04 · Tipo de transacción propio de la cooperativa; sin él, la operación es la normal */
  codigoTipoPropio?: string
}

export interface Deposito extends DatosDeposito {
  registroUnico: string
  /** GOB-I02 · Solo en el aporte: el que vio el cajero. Si ya no corresponde, el backend lo rechaza */
  motivo?: MotivoAporte
  /** CAJ-10 · Series de los billetes que las exigen, en el mismo envío. Nunca en la prevalidación */
  piezas?: SeriesDeposito[]
}

/** Tope del backend de billetes con serie por denominación (LIMITE_SERIES_SUPERADO) */
export const MAXIMO_SERIES = 1_000

export interface SeriesDeposito {
  idDenominacion: number
  cantidadDeclarada: number
  series: string[]
}

/** Ingresos de efectivo que se prevalidan con el mismo cuerpo: depósito (E7-03) y aporte a certificados (E7-10) */
export type TipoIngreso = 'Deposito' | 'Aporte_Certificado'

export const prevalidacionDepositoSchema = z.object({
  tipo: z.enum(['Deposito', 'Aporte_Certificado']),
  monto: z.number().positive(),
  comision: z.number().nonnegative(),
  total: z.number().positive(),
  requiereAutorizacion: z.boolean(),
  activaCuenta: z.boolean(),
  denominacionesConSerie: z.array(z.number().int().positive()).nullish(),
})

/** Monto que la ventanilla debe devolver a la bóveda por pasar su límite de efectivo */
export const excedenteLimiteEfectivoSchema = z.number().positive().nullish()

export const comprobanteDepositoSchema = z.object({
  idTransaccion: z.number().int().positive(),
  numeroComprobante: z.string().min(1),
  nombreTipoPropio: z.string().nullish(),
  estado: z.literal('Completada'),
  monto: z.number().positive().nullish(),
  comision: z.number().nonnegative().nullish(),
  fechaHoraSistema: z.string().nullish(),
  denominacionesConSerie: z.array(z.number().int().positive()).nullish(),
  excedenteLimiteEfectivo: excedenteLimiteEfectivoSchema,
  /** GOB-I02 · Certificado emitido con el aporte */
  certificado: z.object({ idCertificado: z.number().int().positive(), numero: z.string().min(1) }).nullish(),
  /** CAJ-10 · Series registradas en el mismo acto, por denominación */
  seriesRegistradas: z.array(z.object({
    idDenominacion: z.number().int().positive(),
    cantidad: z.number().int().positive(),
  })).nullish(),
  /**
   * CAJ-10 · Denominaciones de `denominacionesConSerie` sin series registradas: vacía en toda operación registrada
   * en el acto. Ausente con `denominacionesConSerie` es un comprobante anterior, que usa el registro posterior.
   */
  seriesPendientes: z.array(z.number().int().positive()).nullish(),
})

export const solicitudMonetariaSchema = z.object({
  idSolicitud: z.number().int().positive(),
  estado: z.enum(['Pendiente', 'Aprobada', 'Ejecutada', 'Rechazada', 'Cancelada', 'Fallida']),
  comentario: z.string().nullish(),
  /** Por qué quedó Fallida, p. ej. SERIES_EFECTIVO_NO_COINCIDEN si cambió la política de series */
  codigoError: z.string().nullish(),
})

export type ComprobanteDeposito = z.infer<typeof comprobanteDepositoSchema>
export type PrevalidacionDeposito = z.infer<typeof prevalidacionDepositoSchema>
export type SolicitudMonetaria = z.infer<typeof solicitudMonetariaSchema>
