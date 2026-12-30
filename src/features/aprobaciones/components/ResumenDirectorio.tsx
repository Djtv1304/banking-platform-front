import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import type { compararDirectorio } from '@/features/aprobaciones/lib/comparacionDirectorio'
import { AntesDespues } from '@/features/aprobaciones/components/AntesDespues'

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
