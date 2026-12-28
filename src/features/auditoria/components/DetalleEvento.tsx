import { useTranslate, useLanguage } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'

import { ComparadorCambios, InsigniaEstado } from '@/shared/ui'
import type { DetalleEvento as DetalleEventoType } from '@/features/auditoria/api/auditoria.contract'
import { TablaEventos } from '@/features/auditoria/components/TablaEventos'
import { nombreEvento, textoDescripcion, nombreOperacion, textoFechaLocal, tonoResultado, tonoSeveridad } from '@/features/auditoria/lib/presentacion'

function esCambiosAntesDespues(cambios: unknown): cambios is { antes: Record<string, unknown>; despues: Record<string, unknown> } {
  if (!cambios || typeof cambios !== 'object') return false
  const c = cambios as Record<string, unknown>
  return c.antes != null && typeof c.antes === 'object' && !Array.isArray(c.antes) &&
         c.despues != null && typeof c.despues === 'object' && !Array.isArray(c.despues)
}

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="font-medium text-heading break-words">{children ?? '—'}</dd>
    </div>
  )
}

export function DetalleEvento({ evento }: { evento: DetalleEventoType }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const cambios = evento.cambios && typeof evento.cambios === 'object'
    ? evento.cambios as Record<string, unknown> : null
  const equipo = cambios?.equipo && typeof cambios.equipo === 'object'
    ? cambios.equipo as Record<string, unknown> : null
  const origenEquipo = equipo && [
    typeof equipo.canal === 'string' ? equipo.canal : null,
    typeof equipo.idTerminal === 'number' ? t('Terminal {id}', { id: equipo.idTerminal }) : null,
    typeof equipo.idJornada === 'number' ? t('Jornada {id}', { id: equipo.idJornada }) : null,
    typeof equipo.origen === 'string' ? equipo.origen : null,
  ].filter(Boolean).join(' · ')
  return (
    <div className="flex flex-col gap-6">
      {/* Encabezado */}
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold text-heading" title={evento.codigoEvento ?? undefined}>{evento.codigoEvento ? nombreEvento(evento.codigoEvento, idioma) : t('Evento #{id}', { id: evento.id })}</h2>
        {evento.codigoEvento && <span className="font-mono text-xs text-muted-foreground">{evento.codigoEvento}</span>}
        <InsigniaEstado tono={tonoResultado(evento.resultado)}>{evento.resultado === 'Exitoso' || evento.resultado === 'Fallido' ? t(evento.resultado) : evento.resultado ?? t('Sin resultado')}</InsigniaEstado>
        {evento.severidad && (
          <InsigniaEstado tono={tonoSeveridad(evento.severidad)}>{evento.severidad === 'Informativo' || evento.severidad === 'Sensible' || evento.severidad === 'Seguridad' ? t(evento.severidad) : evento.severidad}</InsigniaEstado>
        )}
        {evento.formatoAnterior && (
          <InsigniaEstado tono="neutro">{t('Formato anterior')}</InsigniaEstado>
        )}
      </header>

      {/* Campos del evento */}
      <section className="rounded-2xl border border-border bg-card p-5">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Campo etiqueta={t('Fecha local')}>
            <time dateTime={evento.fechaHoraUtc ?? undefined}>{evento.fechaHoraLocal ? t('{fecha} (hora de Ecuador)', { fecha: textoFechaLocal(evento.fechaHoraLocal).replace(' (hora de Ecuador)', '') }) : '—'}</time>
          </Campo>
          <Campo etiqueta={t('Fecha UTC')}>
            <time dateTime={evento.fechaHoraUtc ?? undefined}>{evento.fechaHoraUtc ?? '—'}</time>
          </Campo>
          <Campo etiqueta={t('Usuario')}>
            {evento.usuario != null ? `ID ${evento.usuario}${evento.nombreUsuario ? ' · ' + evento.nombreUsuario : ''}` : '—'}
          </Campo>
          <Campo etiqueta={t('Agencia')}>{evento.agencia}</Campo>
          <Campo etiqueta={t('Canal')}>{evento.canal}</Campo>
          <Campo etiqueta={t('Origen')}>{evento.origen}</Campo>
          {origenEquipo && <Campo etiqueta={t('Equipo de origen')}>{origenEquipo}</Campo>}
          <Campo etiqueta={t('Tipo de objetivo')}>{evento.tipoObjetivo}</Campo>
          <Campo etiqueta={t('ID de objetivo')}>{evento.idObjetivo}</Campo>
          <Campo etiqueta={t('ID de traza')}>{evento.correlacion}</Campo>
          <Campo etiqueta={t('Módulo')}>{evento.modulo}</Campo>
          <Campo etiqueta={t('Descripción')}>{idioma === 'en' ? evento.descripcion : textoDescripcion(evento.descripcion)}</Campo>
        </dl>
      </section>

      {/* Cambios */}
      {evento.cambios != null && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
          <h3 className="text-lg font-semibold text-heading">{t('Cambios')}</h3>
          <p className="text-sm text-muted-foreground">{t('Antes y después tal como se registraron. Los datos personales de clientes llegan enmascarados del servidor.')}</p>
          {esCambiosAntesDespues(evento.cambios) ? (
            <ComparadorCambios
              antes={evento.cambios.antes as Record<string, unknown>}
              despues={evento.cambios.despues as Record<string, unknown>}
            />
          ) : (
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-muted p-4 text-sm">
              {JSON.stringify(evento.cambios, null, 2)}
            </pre>
          )}
        </section>
      )}

      {/* Aprobación */}
      {evento.aprobacion && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
          <h3 className="text-lg font-semibold text-heading">{t('Aprobación')}</h3>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Campo etiqueta={t('Operación')}>{nombreOperacion(evento.aprobacion.operacion, idioma)}</Campo>
            <Campo etiqueta={t('Estado')}>{evento.aprobacion.estado === 'Pendiente' || evento.aprobacion.estado === 'Aprobada' || evento.aprobacion.estado === 'Rechazada' || evento.aprobacion.estado === 'Vencida' || evento.aprobacion.estado === 'Cancelada' ? t(evento.aprobacion.estado) : evento.aprobacion.estado}</Campo>
            <Campo etiqueta={t('Solicitante')}>
              {evento.aprobacion.solicitante
                ? `${evento.aprobacion.solicitante.nombre ?? ''} (ID ${evento.aprobacion.solicitante.idInterno ?? '—'})`
                : '—'}
            </Campo>
            <Campo etiqueta={t('Fecha de solicitud')}>{evento.aprobacion.fechaSolicitud}</Campo>
            <Campo etiqueta={t('Aprobador')}>
              {evento.aprobacion.aprobador
                ? `${evento.aprobacion.aprobador.nombre ?? ''} (ID ${evento.aprobacion.aprobador.idInterno ?? '—'})`
                : '—'}
            </Campo>
            <Campo etiqueta={t('Fecha de resolución')}>{evento.aprobacion.fechaResolucion ?? '—'}</Campo>
          </dl>
          <Link
            to={`/aprobaciones/${evento.aprobacion.idSolicitud}`}
            className="w-fit text-sm font-medium text-link underline underline-offset-4 hover:text-heading"
          >
            {t('Ver solicitud #{id}', { id: evento.aprobacion.idSolicitud })}
          </Link>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
        <h3 className="text-lg font-semibold text-heading">{t('Eventos de la misma petición')}</h3>
        {evento.relacionados.length
          ? <TablaEventos eventos={evento.relacionados} titulo={t('Eventos con el mismo ID de traza')} />
          : <p className="text-sm text-muted-foreground">{t('No hay otros eventos con este ID de traza.')}</p>}
      </section>
    </div>
  )
}
