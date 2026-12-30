import type { ComparacionPolitica } from '@/features/aprobaciones/lib/comparacionPolitica'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

export function ResumenPolitica({ cambio }: { cambio: ComparacionPolitica }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const { control, anterior, propuesta, valores } = cambio
  const formato = new Intl.DateTimeFormat(idioma === 'es' ? 'es-EC' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' })
  const fecha = (dia: string) => <time dateTime={dia}>{formato.format(new Date(dia + 'T00:00:00Z'))}</time>
  const cantidad = (dato: string | number) => control.campo === 'intentos' ? dato : `${dato} ${t(control.unidad)}`

  function resumen(etiqueta: string, dato: typeof anterior) {
    return <div className="min-w-0 space-y-1 p-4">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="text-lg font-semibold break-words text-heading">{dato ? cantidad(dato.valor) : t('Sin valor previo')}</dd>
      {dato && <dd className="text-sm">{t('Vigente desde')} {fecha(dato.vigenciaDesde)}</dd>}
    </div>
  }

  return <>
    <dl aria-label={t('Comparación del estado anterior y el cambio propuesto')}
      className="grid divide-y divide-border rounded-xl border border-border bg-card text-card-foreground sm:grid-cols-2 sm:divide-x sm:divide-y-0">
      {resumen(t('Antes'), anterior)}
      {resumen(t('Después'), propuesta)}
    </dl>
    {valores.length > 0 && <details className="rounded-xl border border-border text-sm">
      <summary className="cursor-pointer rounded-xl p-3 font-medium focus-visible:ring-2 focus-visible:ring-ring">
        {t('Historial de valores')} ({valores.length})
      </summary>
      <ul className="divide-y divide-border">
        {valores.map(v => <li key={v.vigenciaDesde} className="grid gap-1 p-3 sm:grid-cols-3">
          <strong className="break-words">{cantidad(v.valor)}</strong>
          <span>{t('Vigente desde')} {fecha(v.vigenciaDesde)}</span>
          <span>{v.vigenciaHasta ? <>{t('Vigente hasta')} {fecha(v.vigenciaHasta)}</> : t('Sin fecha de fin')}</span>
        </li>)}
      </ul>
    </details>}
  </>
}
