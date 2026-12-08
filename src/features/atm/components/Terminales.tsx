import { useState } from 'react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { ESTADOS_TERMINAL, ETIQUETA_ESTADO_TERMINAL, type Terminal } from '@/features/atm/api/atm.contract'
import { useCambiarEstado, useGavetas, useTerminales } from '@/features/atm/hooks/useAtm'
import { formatearMonto } from '@/features/atm/lib/acceso'

function Gavetas({ id }: { id: number }) {
  const gavetas = useGavetas(id)
  if (gavetas.isPending) return <Cargando texto="Cargando las gavetas…" />
  if (gavetas.isError) return <Aviso tono="error">{mensajeErrorAtm(gavetas.error, 'consultar las gavetas')}</Aviso>
  if (gavetas.data.length === 0) return <Aviso>Este cajero todavía no tiene gavetas configuradas.</Aviso>
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Gavetas del cajero</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1 pr-3">Gaveta</th>
          <th className="py-1 pr-3">Denominación</th>
          <th className="py-1 pr-3">Piezas</th>
          <th className="py-1 pr-3">Capacidad</th>
          <th className="py-1">Monto</th>
        </tr>
      </thead>
      <tbody>
        {gavetas.data.map((g) => (
          <tr key={g.idGaveta} className="border-t border-border">
            <td className="py-1 pr-3">{g.numeroGaveta}{g.estado === 'I' ? ' (inactiva)' : ''}</td>
            <td className="py-1 pr-3">{formatearMonto(g.valor)}</td>
            <td className="py-1 pr-3 tabular-nums">{g.cantidadActual}</td>
            <td className="py-1 pr-3 tabular-nums">{g.capacidad}</td>
            <td className="py-1 tabular-nums">{formatearMonto(g.monto)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Fila({ terminal, puedeCambiar }: { terminal: Terminal; puedeCambiar: boolean }) {
  const [abierta, setAbierta] = useState(false)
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
              aria-label={`Estado del cajero ${terminal.codigoATM}`}
              value={terminal.estado}
              disabled={cambio.isPending}
              onChange={(e) => cambio.mutate({ id: terminal.idATM, estado: e.target.value })}
              className="h-10 rounded-xl border border-border bg-field px-3 text-sm"
            >
              {ESTADOS_TERMINAL.map((e) => (
                <option key={e} value={e}>{ETIQUETA_ESTADO_TERMINAL[e]}</option>
              ))}
            </select>
          ) : (
            <span className="text-sm">{ETIQUETA_ESTADO_TERMINAL[terminal.estado]}</span>
          )}
          <Button variant="outline" size="sm" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)}>
            {abierta ? 'Ocultar gavetas' : 'Ver gavetas'}
          </Button>
        </div>
      </div>
      {cambio.isError && <Aviso tono="error" className="mt-3">{mensajeErrorAtm(toApiError(cambio.error), 'cambiar el estado del cajero')}</Aviso>}
      {abierta && <div className="mt-3"><Gavetas id={terminal.idATM} /></div>}
    </li>
  )
}

export function Terminales({ puedeCambiar }: { puedeCambiar: boolean }) {
  const terminales = useTerminales({ pageSize: '50' }, true)
  if (terminales.isPending) return <Cargando texto="Cargando los cajeros…" />
  if (terminales.isError && !terminales.data) return <Aviso tono="error">{mensajeErrorAtm(terminales.error, 'consultar los cajeros')}</Aviso>
  if (terminales.data.items.length === 0) return <Aviso>Todavía no hay cajeros registrados.</Aviso>
  return (
    <ul className="flex flex-col gap-3">
      {terminales.data.items.map((t) => (
        <Fila key={t.idATM} terminal={t} puedeCambiar={puedeCambiar} />
      ))}
    </ul>
  )
}
