import { z } from 'zod'
import type { Control } from '@/features/parametros/api/politicas'
import type { DetalleSolicitud } from '@/features/aprobaciones/api/aprobaciones.contract'

const valor = z.object({
  valor: z.union([z.string().min(1), z.number()]),
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullish(),
})
const registro = valor.extend({ vigenciaHasta: z.iso.date().nullable() }).refine(
  v => !v.vigenciaHasta || v.vigenciaHasta >= v.vigenciaDesde,
)

type Datos = Pick<DetalleSolicitud, 'tipoObjetivo' | 'antes' | 'despues'>

export function compararPolitica(control: Control | undefined, s: Datos) {
  if (!control || s.tipoObjetivo !== 'Parametro') return
  const filas: unknown[] = Array.isArray(s.antes.valores) ? s.antes.valores : []
  const valores = filas.map(fila => registro.safeParse(fila).data)
  const propuesta = valor.safeParse(s.despues).data
  const fecha = propuesta?.vigenciaDesde
  const aplicables = valores.filter(v => v && fecha && v.vigenciaDesde <= fecha && (!v.vigenciaHasta || fecha <= v.vigenciaHasta))
  const incierto = !fecha || !Array.isArray(s.antes.valores) || valores.includes(undefined) || aplicables.length > 1
  return { control, anterior: incierto ? undefined : aplicables[0], propuesta, valores, incierto }
}

export type ComparacionPolitica = NonNullable<ReturnType<typeof compararPolitica>>
