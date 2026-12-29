import { ArchivoAutorizado } from '@/features/aprobaciones/components/ArchivoAutorizado'
import { BITACORA } from '@/features/aprobaciones/api/archivoAutorizado'
import { Link } from 'react-router'
import { ExternalLink, RefreshCw } from 'lucide-react'
import type { ExportacionRecuperada } from '@/features/aprobaciones/api/seguimientoExportaciones'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Badge, Button } from '@/shared/ui'

interface Props {
  solicitudes: ExportacionRecuperada[]
  ocupado: boolean
  actualizar: () => void
  otra: () => void
}

export function ExportacionesRecuperadas({ solicitudes, ocupado, actualizar, otra }: Props) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const bitacora = solicitudes[0]?.recurso === BITACORA
  const ejecutadas = solicitudes.some(s => s.estado === 'Ejecutada')
  return <section className="grid gap-2 rounded-xl border border-border bg-card p-3 text-sm text-card-foreground">
    <h3 className="font-medium">{t('Mis solicitudes de exportación')}</h3>
    <ul className="grid gap-2" aria-live="polite">
      {solicitudes.map(s => <li key={s.id} className="flex flex-wrap items-center gap-2">
        <Button asChild variant="link" size="sm">
          <Link to={'/aprobaciones/' + s.id} target="_blank" rel="noopener noreferrer">
            {t('Solicitud #{id}', { id: s.id })} · {s.formato}
            <ExternalLink aria-hidden /><span className="sr-only">{t('Se abre en otra pestaña')}</span>
          </Link>
        </Button>
        <Badge variant="outline">{traducir(s.estado)}</Badge>
        {bitacora && s.estado === 'Ejecutada' && <ArchivoAutorizado {...s} ocupado={ocupado} />}
      </li>)}
    </ul>
    {!bitacora && <p>{t('Aquí puedes consultar el estado. La descarga requiere la vista original con sus filtros.')}</p>}
    {!bitacora && ejecutadas && <p>{t('El estado Ejecutada no indica si el archivo ya se descargó. Volver a exportar puede crear otra solicitud.')}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={actualizar}>
        <RefreshCw aria-hidden />{t('Actualizar estado')}
      </Button>
      {solicitudes.every(s => s.estado === 'Ejecutada') &&
        <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={otra}>{t('Preparar otra exportación')}</Button>}
    </div>
  </section>
}
