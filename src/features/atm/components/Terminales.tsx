import { useState } from 'react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { ESTADOS_TERMINAL, ETIQUETA_ESTADO_TERMINAL, MOTIVO_ESTADO_MAX, type Terminal } from '@/features/atm/api/atm.contract'
import { ConfigurarGaveta } from '@/features/atm/components/ConfigurarGaveta'
import { FormularioTerminal } from '@/features/atm/components/FormularioTerminal'
import { SolicitarEfectivo } from '@/features/atm/components/SolicitarEfectivo'
import { useCambiarEstado, useGavetas, useHistorialEstados, useSolicitudesEfectivo, useTerminales } from '@/features/atm/hooks/useAtm'
import { formatearMonto } from '@/features/atm/lib/acceso'
import { piezasEnDescargaPendiente } from '@/features/atm/lib/formularios'

function Historial({ idATM }: { idATM: number }) {
  const historial = useHistorialEstados(idATM)
  if (historial.isPending) return <Cargando texto="Cargando el historial…" />
  if (historial.isError) return <Aviso tono="error">{mensajeErrorAtm(historial.error, 'consultar el historial')}</Aviso>
  if (historial.data.length === 0) return <Aviso>Este ATM todavía no tiene cambios de estado registrados.</Aviso>
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Historial de estados del ATM</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1 pr-3">Fecha</th>
          <th className="py-1 pr-3">Cambio</th>
          <th className="py-1 pr-3">Hecho por</th>
          <th className="py-1">Motivo</th>
        </tr>
      </thead>
      <tbody>
        {historial.data.map((h, i) => (
          <tr key={`${h.fechaHoraUtc ?? ''}-${i}`} className="border-t border-border">
            <td className="py-1 pr-3">{h.fechaHoraUtc ? new Date(h.fechaHoraUtc.endsWith('Z') ? h.fechaHoraUtc : `${h.fechaHoraUtc}Z`).toLocaleString('es-EC') : '—'}</td>
            <td className="py-1 pr-3">{h.anterior ? ETIQUETA_ESTADO_TERMINAL[h.anterior] : '—'} → {ETIQUETA_ESTADO_TERMINAL[h.nuevo]}</td>
            <td className="py-1 pr-3">{h.nombreUsuario ?? (h.usuarioId ? `#${h.usuarioId}` : '—')}</td>
            <td className="py-1">{h.motivo ?? '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Gavetas({ terminal, puedeSolicitar, administrar }: { terminal: Terminal; puedeSolicitar: boolean; administrar: boolean }) {
  const gavetas = useGavetas(terminal.idATM)
  const pendientes = useSolicitudesEfectivo({ idATM: String(terminal.idATM), estado: 'Pendiente' }, true)
  const enDescarga = piezasEnDescargaPendiente(pendientes.data ?? [])
  if (gavetas.isPending) return <Cargando texto="Cargando las gavetas…" />
  if (gavetas.isError) return <Aviso tono="error">{mensajeErrorAtm(gavetas.error, 'consultar las gavetas')}</Aviso>
  return (
    <div className="flex flex-col gap-4">
      {gavetas.data.length === 0 ? (
        <Aviso>Este ATM todavía no tiene gavetas configuradas.</Aviso>
      ) : (
    <table className="w-full text-sm">
      <caption className="sr-only">Gavetas del ATM</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1 pr-3">Gaveta</th>
          <th className="py-1 pr-3">Denominación</th>
          <th className="py-1 pr-3">Piezas</th>
          <th className="py-1 pr-3">Capacidad</th>
          <th className="py-1 pr-3">Monto</th>
          <th className="py-1">Alerta</th>
        </tr>
      </thead>
      <tbody>
        {gavetas.data.map((g) => (
          <tr key={g.idGaveta} className="border-t border-border">
            <td className="py-1 pr-3">{g.numeroGaveta}{g.estado === 'I' ? ' (inactiva)' : ''}</td>
            <td className="py-1 pr-3">{formatearMonto(g.valor)}</td>
            <td className="py-1 pr-3 tabular-nums">{g.cantidadActual}</td>
            <td className="py-1 pr-3 tabular-nums">{g.capacidad}</td>
            <td className="py-1 pr-3 tabular-nums">
              {formatearMonto(g.monto)}
              {enDescarga.has(g.numeroGaveta) && <span className="block text-xs font-semibold text-amber-300">Descarga pendiente de confirmación: {formatearMonto((g.valor ?? 0) * (enDescarga.get(g.numeroGaveta) ?? 0))}</span>}
            </td>
            <td className="py-1">{g.efectivoBajo && (terminal.estado === 'A' || terminal.estado === 'M') ? <span className="font-semibold text-destructive">Efectivo bajo (mínimo {g.minimoPiezas} piezas)</span> : 'Sin alerta'}</td>
          </tr>
        ))}
      </tbody>
    </table>
      )}
      {administrar && <ConfigurarGaveta idATM={terminal.idATM} gavetas={gavetas.data} />}
      {puedeSolicitar && gavetas.data.some((g) => g.estado === 'A') && <SolicitarEfectivo terminal={terminal} gavetas={gavetas.data} enDescarga={enDescarga} />}
    </div>
  )
}

function Fila({ terminal, puedeCambiar, administrar }: { terminal: Terminal; puedeCambiar: boolean; administrar: boolean }) {
  const [abierta, setAbierta] = useState(false)
  const [editando, setEditando] = useState(false)
  const [nuevoEstado, setNuevoEstado] = useState<string | null>(null)
  const cambio = useCambiarEstado()
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-heading">{terminal.codigoATM}</p>
          <p className="text-sm text-muted-foreground">{terminal.ubicacion ?? 'Sin ubicación'} · Agencia {terminal.idAgencia ?? '—'}</p>
        </div>
        <div className="flex items-center gap-2">
          {puedeCambiar ? (
            <select
              aria-label={`Estado del ATM ${terminal.codigoATM}`}
              value={terminal.estado}
              disabled={cambio.isPending || terminal.estado === 'R'}
              onChange={(e) => e.target.value !== terminal.estado && setNuevoEstado(e.target.value)}
              className="h-10 rounded-xl border border-border bg-field px-3 text-sm"
            >
              {ESTADOS_TERMINAL.map((e) => (
                <option key={e} value={e}>{ETIQUETA_ESTADO_TERMINAL[e]}</option>
              ))}
            </select>
          ) : (
            <span className="text-sm">{ETIQUETA_ESTADO_TERMINAL[terminal.estado]}</span>
          )}
          {administrar && (
            <Button variant="outline" size="sm" aria-expanded={editando} onClick={() => setEditando((v) => !v)}>
              Editar
            </Button>
          )}
          <Button variant="outline" size="sm" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)}>
            {abierta ? 'Ocultar gavetas' : 'Ver gavetas'}
          </Button>
        </div>
      </div>
      {cambio.isError && <Aviso tono="error" className="mt-3">{mensajeErrorAtm(toApiError(cambio.error), 'cambiar el estado del ATM')}</Aviso>}
      {editando && <div className="mt-3"><FormularioTerminal terminal={terminal} onListo={() => setEditando(false)} /></div>}
      <DialogoConfirmacion
        abierto={nuevoEstado !== null}
        onAbiertoChange={(a) => !a && setNuevoEstado(null)}
        titulo={`Cambiar el estado de ${terminal.codigoATM}`}
        descripcion={`El ATM pasará a «${ETIQUETA_ESTADO_TERMINAL[nuevoEstado as keyof typeof ETIQUETA_ESTADO_TERMINAL] ?? ''}». Un ATM fuera de servicio deja de atender a los clientes.`}
        textoConfirmar="Cambiar estado"
        destructiva={nuevoEstado !== 'A'}
        procesando={cambio.isPending}
        motivo={{ obligatorio: true, minimo: 5, maximo: MOTIVO_ESTADO_MAX }}
        onConfirmar={(motivo) => cambio.mutate({ id: terminal.idATM, estado: nuevoEstado as string, motivo }, { onSettled: () => setNuevoEstado(null) })}
      />
      {abierta && <div className="mt-3"><Gavetas terminal={terminal} puedeSolicitar={puedeCambiar && terminal.estado !== 'R'} administrar={administrar} /></div>}
      {abierta && (
        <div className="mt-3">
          <h3 className="mb-1 text-sm font-semibold text-heading">Historial de estados</h3>
          <Historial idATM={terminal.idATM} />
        </div>
      )}
    </li>
  )
}

export function Terminales({ puedeCambiar, administrar }: { puedeCambiar: boolean; administrar: boolean }) {
  const [creando, setCreando] = useState(false)
  const terminales = useTerminales({ pageSize: '50' }, true)
  if (terminales.isPending) return <Cargando texto="Cargando los ATM…" />
  if (terminales.isError && !terminales.data) return <Aviso tono="error">{mensajeErrorAtm(terminales.error, 'consultar los ATM')}</Aviso>
  return (
    <div className="flex flex-col gap-3">
      {administrar && (
        <Button className="w-fit" aria-expanded={creando} onClick={() => setCreando((v) => !v)}>
          Nuevo ATM
        </Button>
      )}
      {creando && <FormularioTerminal onListo={() => setCreando(false)} />}
      {terminales.data.items.length === 0 ? (
        <Aviso>Todavía no hay ATM registrados.</Aviso>
      ) : (
        <ul className="flex flex-col gap-3">
          {terminales.data.items.map((t) => (
            <Fila key={t.idATM} terminal={t} puedeCambiar={puedeCambiar} administrar={administrar} />
          ))}
        </ul>
      )}
    </div>
  )
}
