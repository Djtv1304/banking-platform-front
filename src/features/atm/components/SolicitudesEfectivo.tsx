import { useAtmText, localError, dateLabel } from '@/features/atm/lib/use-atm-text'
import { useState } from 'react'

import { Aviso, Button, Cargando } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { ESTADOS_SOLICITUD, MOTIVO_MAX, type SolicitudEfectivo } from '@/features/atm/api/atm.contract'
import { useCodigosAtm, useConfirmarSolicitud, useRechazarSolicitud, useSolicitudesEfectivo } from '@/features/atm/hooks/useAtm'

/** El servidor ya envía la hora de Ecuador, sin zona */


function Tarjeta({ solicitud, codigo, puedeOperar }: { solicitud: SolicitudEfectivo; codigo: string; puedeOperar: boolean }) {
  const { t, label, locale, formatearMonto } = useAtmText()
  const fechaHora = (v?: string | null) => dateLabel(v, locale, true)
  const confirmar = useConfirmarSolicitud()
  const rechazar = useRechazarSolicitud()
  const [motivo, setMotivo] = useState('')
  const [rechazando, setRechazando] = useState(false)
  const pendiente = solicitud.estado === 'Pendiente'
  const error = confirmar.error ?? rechazar.error
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-heading">
          {label(solicitud.tipo)} · {codigo} · {formatearMonto(solicitud.monto)}
        </p>
        <span className="text-sm text-muted-foreground">{label(solicitud.estado)} {t('· N.º')} {solicitud.idSolicitud}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {solicitud.gavetas.map((g) => t('Gaveta {numero}: {cantidad} piezas', { numero: g.numeroGaveta, cantidad: g.cantidad })).join(' · ')}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('Solicitó:')} {solicitud.solicitadoPorNombre ?? `#${solicitud.solicitadoPor}`} · {fechaHora(solicitud.fechaSolicitud)}
        {solicitud.resueltoPor != null && ` · ${solicitud.estado === 'Rechazada' ? t('Rechazó') : t('Confirmó')}: ${solicitud.resueltoPorNombre ?? `#${solicitud.resueltoPor}`} · ${fechaHora(solicitud.fechaResolucion)}`}
      </p>
      {solicitud.motivoRechazo && <p className="mt-1 text-sm">{t('Motivo del rechazo:')} {solicitud.motivoRechazo}</p>}
      {pendiente && puedeOperar && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">{t('La confirma una persona distinta de quien la solicitó (doble custodia).')}</p>
          {rechazando ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label={t('Motivo del rechazo')}
                value={motivo}
                maxLength={MOTIVO_MAX}
                onChange={(e) => setMotivo(e.target.value)}
                className="h-10 min-w-64 flex-1 rounded-xl border border-border bg-field px-3 text-sm"
              />
              <Button size="sm" disabled={!motivo.trim() || rechazar.isPending} onClick={() => rechazar.mutate({ id: solicitud.idSolicitud, motivo: motivo.trim() })}>
                {t('Rechazar solicitud')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRechazando(false)}>{t('Cancelar')}</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button size="sm" disabled={confirmar.isPending} onClick={() => confirmar.mutate(solicitud.idSolicitud)}>
                {confirmar.isPending ? t('Confirmando…') : t('Confirmar')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRechazando(true)}>{t('Rechazar')}</Button>
            </div>
          )}
          {error && <Aviso tono="error">{localError(error, t('resolver la solicitud'), mensajeErrorAtm, t)}</Aviso>}
        </div>
      )}
    </li>
  )
}

export function SolicitudesEfectivo({ puedeOperar }: { puedeOperar: boolean }) {
  const { t, label } = useAtmText()
  const [estado, setEstado] = useState('')
  const solicitudes = useSolicitudesEfectivo(estado ? { estado } : {}, true)
  const codigoDe = useCodigosAtm()
  if (solicitudes.isPending) return <Cargando texto={t('Cargando las solicitudes…')} />
  if (solicitudes.isError) return <Aviso tono="error">{localError(solicitudes.error, t('consultar las solicitudes'), mensajeErrorAtm, t)}</Aviso>
  // Las pendientes primero y, dentro de cada grupo, las más recientes
  const ordenadas = [...solicitudes.data].sort((a, b) => Number(b.estado === 'Pendiente') - Number(a.estado === 'Pendiente') || b.fechaSolicitud.localeCompare(a.fechaSolicitud))
  return (
    <div className="flex flex-col gap-3">
      <label className="flex w-fit flex-col gap-1 text-sm">{t('Estado')}
        <select value={estado} onChange={(e) => setEstado(e.target.value)} className="h-10 rounded-xl border border-border bg-field px-3 text-sm">
          <option value="">{t('Todos')}</option>
          {ESTADOS_SOLICITUD.map((e) => <option key={e} value={e}>{label(e)}</option>)}
        </select>
      </label>
      {ordenadas.length === 0 ? (
        <Aviso>{estado
          ? t('No hay solicitudes de abastecimiento ni de descarga en estado {estado}. Se crean con «Pedir efectivo» en la lista de ATM.', { estado: label(estado) })
          : t('No hay solicitudes de abastecimiento ni de descarga. Se crean con «Pedir efectivo» en la lista de ATM.')}</Aviso>
      ) : (
        <ul className="flex flex-col gap-3">
          {ordenadas.map((s) => <Tarjeta key={s.idSolicitud} solicitud={s} codigo={codigoDe(s.idATM)} puedeOperar={puedeOperar} />)}
        </ul>
      )}
    </div>
  )
}
