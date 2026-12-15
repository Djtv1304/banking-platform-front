import { z } from 'zod'

import type { Mes } from '@/features/contabilidad/lib/mes-contable'

/*
 * E4-09 · Contribución al Seguro de Depósitos del mes, en camelCase.
 *
 * - GET /contabilidad/periodos/{anio}/{mes}/seguro-depositos → el cálculo al último día contable del mes, sin escribir nada.
 *
 * Los asientos los registra el cierre diario de ese último día: hasta entonces llegan en `null`.
 */

export const seguroDepositosEndpoint = ({ anio, mes }: Mes) => `/api/v1/contabilidad/periodos/${anio}/${mes}/seguro-depositos`

const asientoSchema = z.object({ idAsiento: z.number(), numeroAsiento: z.string(), estado: z.string() })

export const seguroDepositosSchema = z.object({
  anio: z.number(),
  mes: z.number(),
  fechaCorte: z.iso.date(),
  /** Porcentajes anuales: 0.6 es 0,6 % */
  tasaPrimaFija: z.number(),
  tasaPrimaVariable: z.number(),
  cobertura: z.number(),
  base: z.number(),
  clientes: z.number(),
  cuentas: z.number(),
  primaFija: z.number(),
  primaVariable: z.number(),
  primaTotal: z.number(),
  clientesNoCubiertos: z.number(),
  totalNoCubierto: z.number(),
  saldoNoCubiertoAnterior: z.number(),
  ajusteNoCubierto: z.number(),
  noCubiertosPorCuenta: z.array(
    z.object({
      idCuentaNoCubierto: z.number(),
      idCuentaContra: z.number(),
      total: z.number(),
      saldoAnterior: z.number(),
      /** Positivo aumenta el saldo de no cubiertos; negativo lo disminuye */
      ajuste: z.number(),
      asiento: asientoSchema.nullable(),
    }),
  ),
  asientoPrima: asientoSchema.nullable(),
})

export type SeguroDepositos = z.infer<typeof seguroDepositosSchema>
export type AsientoSeguro = z.infer<typeof asientoSchema>
