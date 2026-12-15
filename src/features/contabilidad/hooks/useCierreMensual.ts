import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { obtenerCierreMensual, solicitarCierreMensual } from '@/features/contabilidad/api/cierre-mensual.api'
import { CLAVE_CIERRE_MENSUAL, reintentar } from '@/features/contabilidad/hooks/useCierreDiario'
import type { Mes } from '@/features/contabilidad/lib/mes-contable'

/** Siempre fresco: la solicitud se resuelve en otra pantalla y los asientos pendientes cambian durante el día */
export const useCierreMensual = (mes: Mes) =>
  useQuery({
    queryKey: [...CLAVE_CIERRE_MENSUAL, mes.anio, mes.mes],
    queryFn: () => obtenerCierreMensual(mes),
    staleTime: 0,
    retry: reintentar,
  })

/** También si falla: un rechazo suele significar que las verificaciones o la solicitud cambiaron */
export function useSolicitarCierreMensual() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: solicitarCierreMensual,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: CLAVE_CIERRE_MENSUAL }),
        queryClient.invalidateQueries({ queryKey: ['aprobaciones'] }),
      ]),
  })
}
