import { z } from 'zod'
import type { Control } from '@/features/parametros/api/politicas'
import type { DetalleSolicitud } from '@/features/aprobaciones/api/aprobaciones.contract'

const valor = z.object({
  valor: z.union([z.string().min(1), z.number()]),
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullish(),
})
const historial = z.array(valor)

type Datos = Pick<DetalleSolicitud, 'tipoObjetivo' | 'antes' | 'despues'>

export function compararPolitica(control: Control | undefined, s: Datos) {
  if (!control || s.tipoObjetivo !== 'Parametro') return
  const registros = historial.safeParse(s.antes.valores)
  const propuesta = valor.safeParse(s.despues)
  if (!registros.success || !propuesta.success) return

  // La fecha final es inclusiva. Se compara con la víspera, no con la fecha de consulta.
  const inicio = new Date(propuesta.data.vigenciaDesde + 'T00:00:00Z')
  inicio.setUTCDate(inicio.getUTCDate() - 1)
  const vispera = inicio.toISOString().slice(0, 10)
  const valores = registros.data.sort((a, b) => b.vigenciaDesde.localeCompare(a.vigenciaDesde))
  const anterior = valores.find(v => v.vigenciaDesde <= vispera && (!v.vigenciaHasta || v.vigenciaHasta >= vispera))
  return { control, anterior, propuesta: propuesta.data, valores }
}

export type ComparacionPolitica = NonNullable<ReturnType<typeof compararPolitica>>
