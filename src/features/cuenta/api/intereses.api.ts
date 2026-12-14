import { z } from 'zod'

import { CUENTAS_ENDPOINTS } from '@/features/cuenta/api/cuentas.contract'
import { ApiError, apiClient } from '@/shared/api'

const importe = z.string().regex(/^\d+(\.\d{1,6})?$/)
const resumen = z.object({
  idCuenta: z.number().int().positive(),
  estado: z.enum(['AlDia', 'Pendiente', 'NoDisponible', 'NoAplica']),
  procesadoHasta: z.iso.date().nullable(),
  pendiente: importe,
  periodos: z.array(z.object({
    periodo: z.iso.date(),
    devengado: importe,
    pagado: importe,
    retencion: importe,
  })),
})

export const claveIntereses = (idCuenta: number, agencia: string) => ['cuentas', 'intereses', idCuenta, agencia]

export async function consultarIntereses(idCuenta: number, signal: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`${CUENTAS_ENDPOINTS.detalle(idCuenta)}/intereses`, { signal })
  const intereses = resumen.safeParse(data)
  if (!intereses.success || intereses.data.idCuenta !== idCuenta) {
    throw new ApiError('No se pudo leer el resumen de intereses.', status, 'respuesta_invalida')
  }
  return intereses.data
}
