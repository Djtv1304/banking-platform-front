import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { formatCurrency } from '@/shared/i18n/formats'
import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import type { PlanCorte } from '@/features/contabilidad/api/corte.contract'
import { cn } from '@/shared/lib'
import { Button } from '@/shared/ui'

function Dato({ nombre, className, children }: { nombre: string; className?: string; children: ReactNode }) {
  return <div className={cn('min-w-0', className)}><dt className="text-sm text-muted-foreground">{nombre}</dt>
    <dd className="mt-1 font-medium break-words tabular-nums">{children}</dd></div>
}

function descargar(plan: PlanCorte) {
  const { idPlan, contenido, hashPlan, versionObjetivo } = plan
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(new Blob([JSON.stringify({ idPlan, contenido, hashPlan, versionObjetivo }, null, 2)], { type: 'application/json' }))
  enlace.download = 'plan-' + idPlan + '.json'
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60000)
}

export function IdentificacionPlan({ plan }: { plan: PlanCorte }) {
  const t = useTranslate()
  return <section className="grid gap-4 rounded-2xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{t("Plan institucional")}</h2>
      <Button variant="outline" onClick={() => descargar(plan)}><Download />{t("Descargar manifiesto")}</Button>
    </div>
    <dl className="grid gap-4 sm:grid-cols-2">
      <Dato nombre={t("ID del plan")}><code className="select-all">{plan.idPlan}</code></Dato>
      <Dato nombre={t("Preparador institucional")}>{plan.manifiesto.PreparadoPor}</Dato>
      <Dato nombre={t("Hash del plan (SHA-256)")} className="sm:col-span-2"><code className="break-all select-all">{plan.hashPlan}</code></Dato>
    </dl>
    <details><summary className="cursor-pointer font-medium">{t("Manifiesto original (JSON)")}</summary>
      <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap break-all">{plan.contenido}</pre>
    </details>
  </section>
}

export function ManifiestoCorte({ datos }: { datos: PlanCorte["manifiesto"] }) {
  const t = useTranslate()
  const language = useLanguage()
  const usd = (n: number) => formatCurrency(language, n, 'USD')
  const a = datos.ConciliacionAhorro
  const contexto = datos.ContextoSistema
  const custodios = contexto?.custodios
  return <section className="grid min-w-0 gap-5 rounded-2xl border border-border bg-card p-5">
    <h2 className="text-lg font-semibold">{t("Manifiesto de efectivo y ahorro")}</h2>
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Dato nombre={t('ID del corte')}>{datos.IdCorte}</Dato>
      <Dato nombre={t('Fecha y hora de corte')}>{datos.FechaCorte.replace('T', ' ')}</Dato>
      <Dato nombre={t('Número de asiento')}>{datos.NumeroAsiento}</Dato>
      <Dato nombre={t('ID de fecha contable')}>{datos.IdFechaContable}</Dato>
      <Dato nombre={t('ID de agencia')}>{datos.IdAgencia}</Dato>
      <Dato nombre={t('Tipo de evidencia')}>{a.EsEnsayo ? t('Ensayo') : t('Institucional')}</Dato>
    </dl>
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-left text-sm">
        <caption className="pb-3 text-left text-base font-semibold">{t("Controles por custodio (")}{datos.Controles.length})</caption>
        <thead className="sticky top-0 bg-muted"><tr>{(['Auxiliar', 'Custodio', 'Monto', 'Fuente', 'Evidencia'] as const).map(etiqueta => <th scope="col" className="p-3" key={etiqueta}>{t(etiqueta)}</th>)}</tr></thead>
        <tbody>{datos.Controles.map((c, i) => <tr key={i} className="border-b border-border">
          <td className="p-3">{c.CodigoAuxiliar}</td><td className="p-3">{custodios?.find(f => f.codigoAuxiliar === c.CodigoAuxiliar && f.idCustodio === c.IdCustodio)?.nombre ?? c.IdCustodio}</td>
          <td className="p-3 text-right whitespace-nowrap tabular-nums">{usd(c.Monto)}</td>
          <td className="max-w-xs p-3 break-words">{c.Fuente}</td><td className="max-w-xs p-3 break-words">{c.Evidencia}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {datos.DiferenciasControlFisico && <dl className="grid gap-4 sm:grid-cols-3">
      {Object.entries(datos.DiferenciasControlFisico).map(([codigo, diferencia]) =>
        <Dato key={codigo} nombre={t('Diferencia de control físico · {codigo}', { codigo })}>{usd(Number(diferencia))}</Dato>)}
    </dl>}
    <h3 className="font-semibold">{t("Conciliación de ahorro")}</h3>
    <dl className="grid gap-4 sm:grid-cols-3">
      <Dato nombre={t("Mayor 210135")}>{usd(a.Libro210135)}</Dato>
      <Dato nombre={t("Libro PN")}>{usd(a.LibroPN)}</Dato><Dato nombre={t("Operativo PN")}>{usd(a.OperativoPN)}</Dato>
      <Dato nombre={t("Líneas sin mapeo")}>{a.LineasSinMapeo}</Dato>
      <Dato nombre={t("Libro PJ")}>{usd(a.LibroPJ)}</Dato><Dato nombre={t("Operativo PJ")}>{usd(a.OperativoPJ)}</Dato>
      <Dato nombre={t("Evidencia de conciliación")} className="sm:col-span-3">{a.Evidencia}</Dato>
    </dl>
  </section>
}
