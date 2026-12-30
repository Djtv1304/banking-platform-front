import type { ReactNode } from 'react'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { TablaCambios } from '@/shared/ui/comparador-cambios'
import { ausente, type compararDirectorio } from '@/features/aprobaciones/lib/comparacionDirectorio'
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

  type Fila = (typeof cambio.filas)[number]
  const iguales = (f: Fila) => f.anterior !== ausente && f.anterior === f.propuesta
  const visibles = cambio.filas.filter(f => !iguales(f))
  const sinCambios = cambio.filas.filter(iguales)

  function valor(campo: Fila['campo'], dato: string) {
    if (dato === ausente) return <span className="text-muted-foreground" aria-label={t(ausente)} role="img">—</span>
    return (campo === 'desde' || campo === 'hasta') && dato.endsWith('Z')
      ? <time dateTime={dato}>{formato.format(new Date(dato))}</time>
      : traducir(dato)
  }

  function fila({ campo, etiqueta, anterior, propuesta }: Fila) {
    const modificado = anterior !== ausente && propuesta !== ausente && anterior !== propuesta
    return <tr key={campo} className="border-t border-border [overflow-wrap:anywhere]">
      <th scope="row" className="w-1/3 px-3 py-2 text-left font-medium">{traducir(etiqueta)}</th>
      <td className="w-1/3 px-3 py-2">{valor(campo, anterior)}</td>
      <td className="w-1/3 px-3 py-2">
        {modificado ? <mark className="rounded bg-primary/10 px-1 font-semibold text-heading">
          <span className="sr-only">{t('Cambio')} </span>{valor(campo, propuesta)}
        </mark> : valor(campo, propuesta)}
      </td>
    </tr>
  }

  return <>
    {visibles.length > 0 && <TablaCambios>{visibles.map(fila)}</TablaCambios>}
    {sinCambios.length > 0 && <details>
      <summary className="cursor-pointer rounded-lg py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring">
        {t('Campos sin cambios')} ({sinCambios.length})
      </summary>
      <TablaCambios>{sinCambios.map(fila)}</TablaCambios>
    </details>}
    <p className="text-xs text-muted-foreground">{t('Hora de Ecuador continental (America/Guayaquil)')}</p>
    {cambio.esBaja && <p>La baja impide el acceso aunque se conserve el indicador de soporte temporal.</p>}
  </>
}
