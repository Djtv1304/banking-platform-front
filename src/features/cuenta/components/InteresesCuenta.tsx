import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useQuery } from '@tanstack/react-query'

import { claveIntereses, consultarIntereses } from '@/features/cuenta/api/intereses.api'
import { formatearMonto } from '@/features/cuenta/lib/formato'
import { Button, Cargando, ErrorApi } from '@/shared/ui'


export function InteresesCuenta({ idCuenta, agencia }: { idCuenta: number; agencia: string }) {
  const language = useLanguage()
  const mes = new Intl.DateTimeFormat(LOCALES[language], { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const dia = new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'medium', timeZone: 'UTC' })
  const devengo = new Intl.NumberFormat(LOCALES[language], {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6,
  })
  const t = useTranslate()
  const consulta = useQuery({
    queryKey: claveIntereses(idCuenta, agencia),
    queryFn: ({ signal }) => consultarIntereses(idCuenta, signal),
  })

  return (
    <section aria-label={t("Intereses de ahorro")} className="space-y-4 rounded-xl border border-border bg-card p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-heading">{t("Intereses de ahorro")}</h2>
        <Button variant="outline" disabled={consulta.isFetching} onClick={() => void consulta.refetch()}>
          {t("Actualizar")}
        </Button>
      </header>
      {consulta.isPending && <Cargando texto={t("Consultando intereses…")} />}
      {consulta.isError && <ErrorApi error={consulta.error} />}
      {consulta.isSuccess && (
        <>
          {consulta.data.estado === 'NoAplica' && <p>{t("Esta cuenta no devenga intereses.")}</p>}
          {consulta.data.estado === 'NoDisponible' && <p>{t("El cálculo de intereses aún no está disponible.")}</p>}
          {consulta.data.estado === 'Pendiente' && <p>{t("Hay días pendientes de procesar.")}</p>}
          {consulta.data.procesadoHasta && (
            <p className="text-sm text-muted-foreground">
              {t("Procesado hasta")} <time dateTime={consulta.data.procesadoHasta}>{dia.format(new Date(consulta.data.procesadoHasta))}</time>
            </p>
          )}
          {(consulta.data.estado === 'AlDia' || consulta.data.estado === 'Pendiente') && (
            <dl>
              <dt className="text-sm text-muted-foreground">{t("Pendiente de capitalizar")}</dt>
              <dd className="text-lg font-semibold tabular-nums text-heading">{formatearMonto(Number(consulta.data.pendiente), language)}</dd>
            </dl>
          )}
          {consulta.data.periodos.length > 0 && (
            <div className="overflow-x-auto">
              <table aria-label={t("Intereses por período")} className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="p-2">{t("Período")}</th>
                    <th scope="col" className="p-2 text-right">{t("Devengado")}</th>
                    <th scope="col" className="p-2 text-right">{t("Abonado")}</th>
                    <th scope="col" className="p-2 text-right">{t("Retención")}</th>
                  </tr>
                </thead>
                <tbody>
                  {consulta.data.periodos.map(periodo => (
                    <tr key={periodo.periodo} className="border-b border-border last:border-0">
                      <th scope="row" className="p-2 font-medium capitalize">{mes.format(new Date(periodo.periodo))}</th>
                      <td className="p-2 text-right tabular-nums">{devengo.format(Number(periodo.devengado))}</td>
                      <td className="p-2 text-right tabular-nums">{formatearMonto(Number(periodo.pagado), language)}</td>
                      <td className="p-2 text-right tabular-nums">{formatearMonto(Number(periodo.retencion), language)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
