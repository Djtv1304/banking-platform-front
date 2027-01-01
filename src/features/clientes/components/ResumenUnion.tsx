import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'

import { cantidadesSchema } from '@/features/clientes/api/fichas-repetidas'
import { esEstadoCliente } from '@/features/clientes/lib/consulta'
import { clasesConDatos, ETIQUETA_CLASE } from '@/features/clientes/lib/fichas-repetidas'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso } from '@/shared/ui'
import { ComparadorCambios } from '@/shared/ui/comparador-cambios'

const antesSchema = z.object({
  idClienteRepetido: z.number(),
  estadoRepetida: z.string(),
  productosRepetida: cantidadesSchema,
  idClientePrincipal: z.number(),
  estadoPrincipal: z.string(),
  productosPrincipal: cantidadesSchema,
})
const despuesSchema = z.object({
  estadoPrincipal: z.string(),
  reevaluarRiesgo: z.boolean(),
  motivo: z.string(),
})

/** CLI-I02 · Lo que revisa quien aprueba la unión: qué ficha se cierra, cuál queda y por qué */
export function ResumenUnion({ antes, despues }: { antes: Record<string, unknown>; despues: Record<string, unknown> }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const locale = LOCALES[useLanguage()]
  const previo = antesSchema.safeParse(antes)
  const propuesto = despuesSchema.safeParse(despues)
  if (!previo.success || !propuesto.success) return <ComparadorCambios antes={antes} despues={despues} />

  const { data } = previo
  const fichas = [
    { id: data.idClienteRepetido, estado: data.estadoRepetida, cantidades: data.productosRepetida },
    { id: data.idClientePrincipal, estado: data.estadoPrincipal, cantidades: data.productosPrincipal },
  ]
  const { estadoPrincipal, reevaluarRiesgo, motivo } = propuesto.data
  const estadoVisible = (estado: string) => esEstadoCliente(estado) ? localize(estado) : estado
  const fila = (titulo: string, valor: (ficha: (typeof fichas)[number]) => ReactNode) => (
    <tr key={titulo} className="border-t border-border">
      <th scope="row" className="p-3 font-medium text-muted-foreground">{titulo}</th>
      {fichas.map((ficha) => <td key={ficha.id} className="p-3">{valor(ficha)}</td>)}
    </tr>
  )

  return <div className="space-y-4">
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{t('Comparación de las dos fichas')}</caption>
        <thead className="bg-muted/50"><tr>
          <td className="p-3" />
          <th scope="col" className="p-3">{t('Se cierra')}</th>
          <th scope="col" className="p-3">{t('Queda')}</th>
        </tr></thead>
        <tbody>
          {fila(t('Ficha'), ({ id }) => <Link to={`/clientes-busqueda/${id}`}
            className="rounded font-medium text-link underline focus-visible:outline-2">{t('Cliente #{id}', { id })}</Link>)}
          {fila(t('Estado'), ({ estado }) => estadoVisible(estado))}
          {clasesConDatos(fichas).map((clase) => fila(t(ETIQUETA_CLASE[clase]), ({ cantidades }) => cantidades[clase].toLocaleString(locale)))}
        </tbody>
      </table>
    </div>
    <p className="break-words"><span className="font-semibold text-heading">{t('Motivo:')}</span> {motivo}</p>
    <AvisoUnion idRepetida={data.idClienteRepetido} idPrincipal={data.idClientePrincipal} reevaluarRiesgo={reevaluarRiesgo}
      estadoNuevo={estadoPrincipal === data.estadoPrincipal ? undefined : estadoPrincipal} />
  </div>
}

/** Qué va a pasar al unirlas, igual para quien la pide y quien la aprueba */
export function AvisoUnion({ idRepetida, idPrincipal, estadoNuevo, reevaluarRiesgo }: {
  idRepetida: number
  idPrincipal: number
  /** Solo si la ficha que queda cambia de estado */
  estadoNuevo?: string
  reevaluarRiesgo: boolean
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  return <Aviso>
    <p>{t('La ficha #{repetida} se cierra y todo lo suyo pasa a la #{principal}. No se puede deshacer.', {
      repetida: idRepetida, principal: idPrincipal,
    })}</p>
    {estadoNuevo && <p>{t('La ficha que queda pasará al estado {estado}.', { estado: localize(estadoNuevo) })}</p>}
    {reevaluarRiesgo && <p>{t('Habrá que evaluar de nuevo el riesgo del cliente.')}</p>}
  </Aviso>
}
