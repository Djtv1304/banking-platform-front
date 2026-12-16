import { z } from 'zod'

/*
 * E7-10 · GET /caja/cuentas/{idCuenta}/certificados (solo CAJERO, en su agencia): lo que la ventanilla
 * necesita para recibir un aporte o pagar una redención, sin la liquidación ni las deudas.
 * El aporte va a POST /caja/jornadas/{idJornada}/aportes con el cuerpo del depósito; la redención se paga
 * con el retiro más `idRedencion`. Ninguno de los dos tiene prevalidación: el back responde al registrar.
 */
export const certificadosVentanillaSchema = z.object({
  estado: z.string(),
  /** Aplica mientras la cuenta está `PendienteDeposito` */
  minimoPrimerAporte: z.number().nonnegative(),
  /** Tope calculado por el backend; `null` cuando no hay capital social contable disponible. */
  montoAdicionalPermitido: z.number().nonnegative().nullable(),
  redencionPorPagar: z.object({
    idRedencion: z.number().int().positive(),
    montoAutorizado: z.number().positive(),
  }).nullable(),
})

export type CertificadosVentanilla = z.infer<typeof certificadosVentanillaSchema>
export type RedencionPorPagar = NonNullable<CertificadosVentanilla['redencionPorPagar']>
