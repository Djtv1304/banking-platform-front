import type { ReactNode } from 'react'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import type { compararDirectorio } from '@/features/aprobaciones/lib/comparacionDirectorio'
import type { ComparacionPolitica } from '@/features/aprobaciones/lib/comparacionPolitica'

function AntesDespues({ children, etiqueta }: { children: ReactNode; etiqueta?: string }) {
  const t = useTranslate()
  return <dl aria-label={etiqueta ?? t('Comparación del estado anterior y el cambio propuesto')}
    className="grid divide-y divide-border rounded-xl border border-border bg-card text-card-foreground sm:grid-cols-2 sm:divide-x sm:divide-y-0">
    {children}
  </dl>
}

export function ResumenPolitica({ cambio }: { cambio: ComparacionPolitica }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const { control, anterior, propuesta, valores, incierto } = cambio
  const formato = new Intl.DateTimeFormat(idioma === 'es' ? 'es-EC' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' })
  const fecha = (dia: string) => <time dateTime={dia}>{formato.format(new Date(dia + 'T00:00:00Z'))}</time>
  const cantidad = (dato: string | number) => control.campo === 'intentos' ? dato : `${dato} ${t(control.unidad)}`

  const fin = (dia?: string | null) => dia ? <>{t('Vigente hasta')} {fecha(dia)}</> : t('Sin fecha límite')
  function resumen(etiqueta: string, dato: typeof propuesta, ausencia: string) {
    return <div className="min-w-0 space-y-1 p-4">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="text-lg font-semibold break-words text-heading">{dato ? cantidad(dato.valor) : ausencia}</dd>
      {dato && <dd className="text-sm">{t('Vigente desde')} {fecha(dato.vigenciaDesde)}</dd>}
      {dato && <dd className="text-sm">{fin(dato.vigenciaHasta)}</dd>}
    </div>
  }

  return <>
    <AntesDespues>
      {resumen(t('Antes'), anterior, incierto ? t('No se puede determinar el valor anterior.') : t('Sin valor anterior vigente'))}
      {resumen(t('Después'), propuesta, t('Propuesta incompleta'))}
    </AntesDespues>
    {valores.length > 0 && <details className="rounded-xl border border-border text-sm">
      <summary className="cursor-pointer rounded-xl p-3 font-medium focus-visible:ring-2 focus-visible:ring-ring">
        {t('Historial de valores')} ({valores.length})
      </summary>
      <ul className="divide-y divide-border">
        {valores.map((v, i) => <li key={i} className="grid gap-1 p-3 sm:grid-cols-3">
          {v ? <>
            <strong className="break-words">{cantidad(v.valor)}</strong>
            <span>{t('Vigente desde')} {fecha(v.vigenciaDesde)}</span>
            <span>{fin(v.vigenciaHasta)}</span>
          </> : <span>{t('Registro incompleto')}</span>}
        </li>)}
      </ul>
    </details>}
  </>
}

export function ResumenDirectorio({ cambio }: { cambio: ReturnType<typeof compararDirectorio> }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const idioma = useLanguage()
  const formato = new Intl.DateTimeFormat(idioma === 'es' ? 'es-EC' : 'en-US', {
    dateStyle: 'medium', timeStyle: 'medium', timeZone: 'America/Guayaquil',
  })

  function celda(titulo: string, dato: string, fecha: boolean) {
    return <div className="min-w-0 space-y-1 p-4">
      <dt className="text-sm text-muted-foreground">{titulo}</dt>
      <dd className="font-medium text-heading [overflow-wrap:anywhere]">
        {fecha && dato.endsWith('Z')
          ? <time dateTime={dato}>{formato.format(new Date(dato))}</time>
          : traducir(dato)}
      </dd>
    </div>
  }

  return <>
    <p className="text-sm text-muted-foreground">Hora de Ecuador continental (America/Guayaquil)</p>
    {cambio.filas.map(({ campo, etiqueta, anterior, propuesta }) => {
      const fecha = campo === 'desde' || campo === 'hasta'
      return <section key={campo} className="space-y-1">
        <h3 className="font-medium">{traducir(etiqueta)} {anterior !== propuesta &&
          <span className="text-xs text-muted-foreground">{t('Cambio')}</span>}</h3>
        <AntesDespues etiqueta={traducir(etiqueta)}>
          {celda(t('Antes'), anterior, fecha)}
          {celda(t('Después'), propuesta, fecha)}
        </AntesDespues>
      </section>
    })}
    {cambio.esBaja && <p>La baja impide el acceso aunque se conserve el indicador de soporte temporal.</p>}
  </>
}
