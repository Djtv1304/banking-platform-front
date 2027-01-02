import { z } from 'zod'

import { reversoEndpoint } from '@/features/caja/api/reverso.contract'
import { ApiError, apiClient } from '@/shared/api'

/*
 * PAR-I05 (#877) · GET /transacciones/{idTransaccion}/reverso/vista-previa?fechaValor= → saldo, interés y asientos que
 * dejaría el reverso (Backend/app/modules/transacciones/reversos_vista.py). No registra nada. CAJERO y SUPERVISOR.
 * La fecha valor va del día de la operación a la fecha contable vigente (422 FECHA_VALOR_INVALIDA).
 */

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const vistaPreviaReversoSchema = z.object({
  fechaOperacion: dia,
  fechaContable: dia,
  fechaValor: dia,
  cuentas: z.array(z.object({
    idCuenta: z.number(),
    numeroCuenta: z.string(),
    saldoActual: z.number(),
    saldoResultante: z.number(),
    ajusteInteres: z.number(),
  })),
  asientos: z.array(z.object({
    origen: z.enum(['Reverso', 'AjusteInteres']),
    lineas: z.array(z.object({
      codigoCuenta: z.string(),
      nombreCuenta: z.string(),
      tipoMovimiento: z.enum(['DEBITO', 'CREDITO']),
      monto: z.number(),
    })),
  })),
})
export type VistaPreviaReverso = z.infer<typeof vistaPreviaReversoSchema>

export async function consultarVistaPreviaReverso(idTransaccion: number, fechaValor: string | undefined, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`${reversoEndpoint(idTransaccion)}/vista-previa`, { params: { fechaValor }, signal })
  const leida = vistaPreviaReversoSchema.safeParse(data)
  if (!leida.success) throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  return leida.data
}
