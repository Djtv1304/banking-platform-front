import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import type { Manifiesto, PlanCorte } from '@/features/contabilidad/api/corte.contract'
import { Aviso, Button } from '@/shared/ui'

const dinero = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const usd = (n: number) => dinero.format(n)
function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-sm text-muted-foreground">{nombre}</dt>
    <dd className="mt-1 font-medium break-words tabular-nums">{children}</dd></div>
}

function descargar(plan: PlanCorte) {
  const { IdPlan, Contenido, HashPlan, IdSolicitud } = plan
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(new Blob([JSON.stringify({ IdPlan, Contenido, HashPlan, IdSolicitud }, null, 2)], { type: 'application/json' }))
  enlace.download = (IdSolicitud === null ? 'plan-' : 'recibo-') + IdPlan + '.json'
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60000)
}

export function IdentificacionPlan({ plan }: { plan: PlanCorte }) {
  const recibo = plan.IdSolicitud !== null
  return <section className="grid gap-4 rounded-2xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{recibo ? 'Recibo de aprobación' : 'Plan institucional'}</h2>
      <Button variant="outline" onClick={() => descargar(plan)}><Download /> Descargar {recibo ? 'recibo' : 'plan'}</Button>
    </div>
    {recibo && <Aviso>Conserva el recibo y su signo negativo para SSMS. La aprobación no ejecutó el corte.</Aviso>}
    <dl className="grid gap-4 sm:grid-cols-2">
      {recibo && <Dato nombre="IdSolicitud"><strong className="text-2xl">{plan.IdSolicitud}</strong></Dato>}
      <Dato nombre="ID del plan"><code className="select-all">{plan.IdPlan}</code></Dato>
      <Dato nombre="Preparador institucional">{plan.contenido.PreparadoPor}</Dato>
      <div className="sm:col-span-2"><Dato nombre="Hash del plan (SHA-256)"><code className="break-all select-all">{plan.HashPlan}</code></Dato></div>
    </dl>
    <details><summary className="cursor-pointer font-medium">Manifiesto original (JSON)</summary>
      <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap break-all">{plan.Contenido}</pre>
    </details>
  </section>
}

export function ManifiestoCorte({ datos }: { datos: Manifiesto }) {
  const a = datos.ConciliacionAhorro
  return <section className="grid min-w-0 gap-5 rounded-2xl border border-border bg-card p-5">
    <h2 className="text-lg font-semibold">Manifiesto de efectivo y ahorro</h2>
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Dato nombre="ID del corte">{datos.IdCorte}</Dato>
      <Dato nombre="Fecha y hora de corte">{datos.FechaCorte.replace('T', ' ')}</Dato>
      <Dato nombre="Número de asiento">{datos.NumeroAsiento}</Dato>
      <Dato nombre="ID de fecha contable">{datos.IdFechaContable}</Dato>
      <Dato nombre="ID de agencia">{datos.IdAgencia}</Dato>
      <Dato nombre="Tipo de evidencia">{a.EsEnsayo ? 'Ensayo' : 'Institucional'}</Dato>
    </dl>
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-left text-sm">
        <caption className="pb-3 text-left text-base font-semibold">Controles por custodio ({datos.Controles.length})</caption>
        <thead className="sticky top-0 bg-muted"><tr>{['Auxiliar', 'Custodio', 'Monto', 'Fuente', 'Evidencia'].map(t => <th scope="col" className="p-3" key={t}>{t}</th>)}</tr></thead>
        <tbody>{datos.Controles.map((c, i) => <tr key={i} className="border-b border-border">
          <td className="p-3">{c.CodigoAuxiliar}</td><td className="p-3">{c.IdCustodio}</td>
          <td className="p-3 text-right whitespace-nowrap tabular-nums">{usd(c.Monto)}</td>
          <td className="max-w-xs p-3 break-words">{c.Fuente}</td><td className="max-w-xs p-3 break-words">{c.Evidencia}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <h3 className="font-semibold">Conciliación de ahorro</h3>
    <dl className="grid gap-4 sm:grid-cols-3">
      <Dato nombre="Mayor 210135">{usd(a.Libro210135)}</Dato>
      <Dato nombre="Libro PN">{usd(a.LibroPN)}</Dato><Dato nombre="Operativo PN">{usd(a.OperativoPN)}</Dato>
      <Dato nombre="Líneas sin mapeo">{a.LineasSinMapeo}</Dato>
      <Dato nombre="Libro PJ">{usd(a.LibroPJ)}</Dato><Dato nombre="Operativo PJ">{usd(a.OperativoPJ)}</Dato>
      <div className="sm:col-span-3"><Dato nombre="Evidencia de conciliación">{a.Evidencia}</Dato></div>
    </dl>
  </section>
}
