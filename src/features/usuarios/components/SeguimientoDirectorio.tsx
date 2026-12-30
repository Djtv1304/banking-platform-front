import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, ClipboardList, RefreshCw } from 'lucide-react'
import { accionEjecutada, type Seguimiento } from '@/features/usuarios/api/seguimientoDirectorio'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Badge, Button, ErrorApi } from '@/shared/ui'

function Resultado({ fila, seguimiento }: { fila: Seguimiento; seguimiento: SeguimientoDirectorio }) {
  const t = useTranslate()
  const accion = useQuery({
    queryKey: ['aprobaciones', 'accion-directorio', seguimiento.alcance, fila.idSolicitud],
    queryFn: ({ signal }) => accionEjecutada(fila, seguimiento.sujeto, signal),
    retry: false, gcTime: 0, staleTime: Infinity,
  })
  if (accion.isError) return <ErrorApi error={accion.error} reintentar={() => void accion.refetch()} />
  if (!accion.data) return null
  if (accion.data === 'Baja') return t('La baja ya se aplicó.')
  return <span>{t('La solicitud puede estar pendiente de sincronización. Revisa la ficha para comprobar si se aplicó.')}</span>
}

function Estado({ fila, seguimiento }: { fila: Seguimiento; seguimiento: SeguimientoDirectorio }) {
  const t = useTranslate()
  switch (fila.estado) {
    case 'Pendiente': return t('Solicitud pendiente de aprobación independiente.')
    case 'Aprobada': return t('La solicitud fue aprobada y espera su ejecución.')
    case 'Ejecutada': return <Resultado fila={fila} seguimiento={seguimiento} />
    case 'Rechazada': return t('El cambio no se aplicó. Consulta el motivo en Aprobaciones.')
    case 'Cancelada': return t('Se canceló la solicitud.')
    case 'Fallida': return t('Revisa el resultado en Aprobaciones antes de volver a solicitar el cambio.')
  }
}

export function SeguimientoSolicitudes({ seguimiento }: { seguimiento: SeguimientoDirectorio }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const [limite, ampliar] = useState(3)
  const { solicitudes, error, ocupado, actualizar } = seguimiento
  if (error) return <ErrorApi error={error} mensaje={t('No se pudieron consultar tus solicitudes de directorio.')} reintentar={actualizar} />
  if (!solicitudes.length) return null
  return <section aria-label={t('Mis solicitudes de directorio')} className="min-w-0 rounded-2xl border border-primary/25 bg-primary/5 p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 font-semibold text-heading"><ClipboardList aria-hidden className="size-4 shrink-0 text-link" />{t('Mis solicitudes de directorio')}</h3>
      <Button type="button" variant="ghost" size="sm" disabled={ocupado} onClick={actualizar}>
        <RefreshCw aria-hidden className={ocupado ? 'motion-safe:animate-spin' : undefined} />{t('Actualizar estado')}
      </Button>
    </div>
    <ul className="divide-y divide-border" aria-live="polite" aria-busy={ocupado}>
      {solicitudes.slice(0, limite).map(fila => <li key={fila.idSolicitud} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <strong>{t('Solicitud #{id}', { id: fila.idSolicitud })}</strong>
            <Badge variant="outline" className="bg-card">{traducir(fila.estado)}</Badge>
          </div>
          <div className="text-muted-foreground"><Estado fila={fila} seguimiento={seguimiento} /></div>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to={'/aprobaciones/' + fila.idSolicitud} aria-label={t('Ver solicitud #{id}', { id: fila.idSolicitud })}>
            {t('Ver solicitud')}<ArrowRight aria-hidden />
          </Link>
        </Button>
      </li>)}
    </ul>
    {solicitudes.length > limite && <Button type="button" variant="link" size="sm" onClick={() => ampliar(limite + 3)}>
      {t('Ver más solicitudes')}
    </Button>}
  </section>
}
