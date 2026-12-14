import { useQuery } from '@tanstack/react-query'

import { obtenerSeguroDepositos } from '@/features/contabilidad/api/seguro-depositos.api'
import { CLAVE_CIERRE_MENSUAL, reintentar } from '@/features/contabilidad/hooks/useCierreDiario'
import type { Mes } from '@/features/contabilidad/lib/mes-contable'

/** Bajo la clave del cierre mensual: cerrar el último día del mes registra sus asientos */
export const useSeguroDepositos = (mes: Mes) =>
  useQuery({
    queryKey: [...CLAVE_CIERRE_MENSUAL, mes.anio, mes.mes, 'seguro-depositos'],
    queryFn: () => obtenerSeguroDepositos(mes),
    staleTime: 0,
    retry: reintentar,
  })
