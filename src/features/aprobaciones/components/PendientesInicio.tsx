import { useQuery } from '@tanstack/react-query'
import { ChevronRight, FileText } from 'lucide-react'
import { Link } from 'react-router'

import { useActividadReciente } from '@/features/auth'
import { obtenerBandeja } from '@/features/aprobaciones/api/aprobaciones.api'
import { useAccesosAprobaciones, useClaveAprobaciones } from '@/features/aprobaciones/hooks/useAprobaciones'
import { etiquetaObjetivo, responsable, idLegible } from '@/features/aprobaciones/lib/presentacion'
import { Badge } from '@/shared/ui'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

/** Cuántas solicitudes se listan en el Inicio; el resto se ve en /aprobaciones */
export const MAXIMO_PENDIENTES_INICIO = 5

const fecha = (iso: string, language: 'es' | 'en') => new Date(iso).toLocaleString(language === 'en' ? 'en-US' : 'es-EC', { timeZone: 'America/Guayaquil', dateStyle: 'medium', timeStyle: 'short' })

/**
 * Inicio · solicitudes pendientes reales de la bandeja de aprobaciones.
 * Sin permiso para ver aprobaciones no se muestra nada. Como en las notificaciones,
 * sólo se refresca con actividad reciente para no renovar la sesión sola (DSO-001).
 */
export function PendientesInicio() {
  const t = useTranslate()
  const language = useLanguage()
  const accesos = useAccesosAprobaciones()
  const clave = useClaveAprobaciones()
  const activo = useActividadReciente()
  const puedeVer = accesos.data?.puedeVer === true
  const bandeja = useQuery({
    queryKey: [...clave, 'inicio', 'pendientes'],
    queryFn: () => obtenerBandeja('pendientes', 1),
    enabled: puedeVer,
    retry: false,
    refetchInterval: activo ? 30_000 : false,
    refetchIntervalInBackground: false,
  })

  if (!puedeVer) return null

  const items = bandeja.data?.items.slice(0, MAXIMO_PENDIENTES_INICIO) ?? []
  const total = bandeja.data?.total ?? 0
  const pendientesParaMi = typeof bandeja.data?.pendientesParaMi === 'number'
    ? bandeja.data.pendientesParaMi
    : typeof accesos.data?.pendientesParaMi === 'number'
      ? accesos.data.pendientesParaMi
      : 0

  return (
    <section aria-labelledby="pendientes-inicio" className="rounded-2xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id="pendientes-inicio" className="font-semibold text-heading">
            {t('Pendientes por revisar')}
            {bandeja.data && <span className="ml-2 text-sm font-normal text-muted-foreground">({total})</span>}
          </h2>
          {pendientesParaMi > 0 && (
            <Badge className="h-6 bg-primary/15 px-2.5 text-link">
              {t('{total} para aprobar', { total: pendientesParaMi })}
            </Badge>
          )}
        </div>
        <Link to="/aprobaciones" className="text-sm font-medium text-link hover:underline">
          {t('Ver todas')}
        </Link>
      </div>
      {bandeja.isError ? (
        <p role="alert" className="mt-4 text-sm text-muted-foreground">{t('No se pudieron consultar las solicitudes pendientes.')}</p>
      ) : bandeja.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">{t('Consultando solicitudes pendientes…')}</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{t('No tienes solicitudes pendientes.')}</p>
      ) : (
        <ul className="mt-4 flex flex-col">
          {items.map((s) => (
            <li key={s.idSolicitud}>
              <Link
                to={`/aprobaciones/${s.idSolicitud}`}
                className="-mx-2 flex items-center gap-3 rounded-lg border-b border-border px-2 py-3 transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-link">
                  <FileText className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {t('Solicitud #{id}', { id: s.idSolicitud })} · {etiquetaObjetivo(s.tipoObjetivo, t)} {idLegible(s.tipoObjetivo, s.idObjetivo, t, s.persona)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {responsable(s.solicitante)} · <time dateTime={s.fechaSolicitud}>{fecha(s.fechaSolicitud, language)}</time>
                  </span>
                </span>
                {s.puedeAprobar && <Badge className="h-6 bg-info/25 px-2.5 text-foreground">{t('Te toca')}</Badge>}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
