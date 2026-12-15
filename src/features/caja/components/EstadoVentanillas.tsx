import type { ReactNode } from 'react'

import { Aviso, Cargando } from '@/shared/ui'
import { ErrorBloque } from '@/features/caja/components/Bloques'
import type { VentanillasAbiertas } from '@/features/caja/hooks/useVentanillasAbiertas'

type Estado = Pick<VentanillasAbiertas, 'contexto' | 'idAgencia' | 'consulta' | 'jornadas'>

/**
 * Lo que muestran las bandejas del supervisor mientras no hay jornadas que revisar: la agencia operativa
 * pendiente o sin elegir, la carga, el error o la agencia sin jornadas abiertas. `null` cuando hay jornadas.
 */
export function estadoVentanillas({ contexto, idAgencia, consulta, jornadas }: Estado): ReactNode {
  if (contexto.isPending) return <Cargando texto="Verificando tu agencia operativa…" />
  if (contexto.isError) {
    return <ErrorBloque error={contexto.error} que="consultar tu agencia operativa" cargando={contexto.isFetching} reintentar={() => void contexto.refetch()} />
  }
  if (idAgencia === null) return <Aviso>Elige tu agencia operativa para ver las ventanillas que supervisas.</Aviso>
  if (consulta.isPending) return <Cargando texto="Buscando las jornadas abiertas…" />
  if (consulta.isError) {
    return <ErrorBloque error={consulta.error} que="consultar las jornadas de caja" cargando={consulta.isFetching} reintentar={() => void consulta.refetch()} />
  }
  if (jornadas.length === 0) return <Aviso>No hay jornadas de caja abiertas en tu agencia.</Aviso>
  return null
}
