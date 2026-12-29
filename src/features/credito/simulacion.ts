import { z } from 'zod'
import { apiClient } from '@/shared/api'
import type { FechasCuota } from '@/features/credito/VencimientoCuota'

export type Simulacion = {
  cuotaReferencial: number
  tasaNominalAnual?: number
  costoTotal?: number
  totalIntereses: number
  totalSeguros: number
  totalImpuestos: number
  condicionesSeguro?: {
    huella: string
    rubros: { id: number; nombre: string; tipoCalculo: string; valor: number }[]
  }
  plan: ({ numero: number; capital: number; interes: number; valor: number } & FechasCuota)[]
}

export const condiciones = z.object({
  idSubProducto: z.number().int().positive().max(2147483647),
  monto: z.string().regex(/^[0-9]{1,16}(?:\.[0-9]{1,2})?$/),
  plazoMeses: z.number().int().min(1).max(600),
  sistemaAmortizacion: z.enum(['FRANCES', 'ALEMAN']),
})

export type CondicionesSimulacion = z.infer<typeof condiciones>

export function condicionesDesdeNavegacion(state: unknown): CondicionesSimulacion | undefined {
  const resultado = z.object({ simulacion: condiciones }).safeParse(state)
  return resultado.success ? resultado.data.simulacion : undefined
}

export async function simularCredito(datos: CondicionesSimulacion & { idTipoCredito: number }) {
  return (await apiClient.post<Simulacion>('/api/v1/creditos/simulaciones', datos)).data
}

