import { useState } from 'react'

import { Aviso, Button, Cargando } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { ESTADOS_SOLICITUD, MOTIVO_MAX, type SolicitudEfectivo } from '@/features/atm/api/atm.contract'
import { useCodigosAtm, useConfirmarSolicitud, useRechazarSolicitud, useSolicitudesEfectivo } from '@/features/atm/hooks/useAtm'
import { formatearMonto } from '@/features/atm/lib/acceso'

/** El servidor ya envía la hora de Ecuador, sin zona */
const fechaHora = (v?: string | null) => (v ? v.replace('T', ' ').slice(0, 16) : '—')

function Tarjeta({ solicitud, codigo, puedeOperar }: { solicitud: SolicitudEfectivo; codigo: string; puedeOperar: boolean }) {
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
          {solicitud.tipo} · {codigo} · {formatearMonto(solicitud.monto)}
        </p>
        <span className="text-sm text-muted-foreground">{solicitud.estado} · N.º {solicitud.idSolicitud}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {solicitud.gavetas.map((g) => `Gaveta ${g.numeroGaveta}: ${g.cantidad} piezas`).join(' · ')}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Solicitó: {solicitud.solicitadoPorNombre ?? `#${solicitud.solicitadoPor}`} · {fechaHora(solicitud.fechaSolicitud)}
        {solicitud.resueltoPor != null && ` · ${solicitud.estado === 'Rechazada' ? 'Rechazó' : 'Confirmó'}: ${solicitud.resueltoPorNombre ?? `#${solicitud.resueltoPor}`} · ${fechaHora(solicitud.fechaResolucion)}`}
      </p>
      {solicitud.motivoRechazo && <p className="mt-1 text-sm">Motivo del rechazo: {solicitud.motivoRechazo}</p>}
      {pendiente && puedeOperar && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">La confirma una persona distinta de quien la solicitó (doble custodia).</p>
          {rechazando ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Motivo del rechazo"
                value={motivo}
                maxLength={MOTIVO_MAX}
                onChange={(e) => setMotivo(e.target.value)}
                className="h-10 min-w-64 flex-1 rounded-xl border border-border bg-field px-3 text-sm"
              />
              <Button size="sm" disabled={!motivo.trim() || rechazar.isPending} onClick={() => rechazar.mutate({ id: solicitud.idSolicitud, motivo: motivo.trim() })}>
                Rechazar solicitud
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRechazando(false)}>Cancelar</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button size="sm" disabled={confirmar.isPending} onClick={() => confirmar.mutate(solicitud.idSolicitud)}>
                {confirmar.isPending ? 'Confirmando…' : 'Confirmar'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRechazando(true)}>Rechazar</Button>
            </div>
          )}
          {error && <Aviso tono="error">{mensajeErrorAtm(error, 'resolver la solicitud')}</Aviso>}
        </div>
      )}
    </li>
  )
}

export function SolicitudesEfectivo({ puedeOperar }: { puedeOperar: boolean }) {
  const [estado, setEstado] = useState('')
  const solicitudes = useSolicitudesEfectivo(estado ? { estado } : {}, true)
  const codigoDe = useCodigosAtm()
  if (solicitudes.isPending) return <Cargando texto="Cargando las solicitudes…" />
  if (solicitudes.isError) return <Aviso tono="error">{mensajeErrorAtm(solicitudes.error, 'consultar las solicitudes')}</Aviso>
  // Las pendientes primero y, dentro de cada grupo, las más recientes
  const ordenadas = [...solicitudes.data].sort((a, b) => Number(b.estado === 'Pendiente') - Number(a.estado === 'Pendiente') || b.fechaSolicitud.localeCompare(a.fechaSolicitud))
  return (
    <div className="flex flex-col gap-3">
      <label className="flex w-fit flex-col gap-1 text-sm">Estado
        <select value={estado} onChange={(e) => setEstado(e.target.value)} className="h-10 rounded-xl border border-border bg-field px-3 text-sm">
          <option value="">Todos</option>
          {ESTADOS_SOLICITUD.map((e) => <option key={e}>{e}</option>)}
        </select>
      </label>
      {ordenadas.length === 0 ? (
        <Aviso>No hay solicitudes de abastecimiento ni de descarga{estado ? ` en estado ${estado}` : ''}. Se crean con «Pedir efectivo» en la lista de ATM.</Aviso>
      ) : (
        <ul className="flex flex-col gap-3">
          {ordenadas.map((s) => <Tarjeta key={s.idSolicitud} solicitud={s} codigo={codigoDe(s.idATM)} puedeOperar={puedeOperar} />)}
        </ul>
      )}
    </div>
  )
}
