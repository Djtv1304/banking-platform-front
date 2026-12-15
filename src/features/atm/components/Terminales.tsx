import { useState } from 'react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { ESTADOS_TERMINAL, ETIQUETA_ESTADO_TERMINAL, MOTIVO_ESTADO_MAX, type Terminal } from '@/features/atm/api/atm.contract'
import { useCambiarEstado, useGavetas, useTerminales } from '@/features/atm/hooks/useAtm'
import { formatearMonto, type accesoAtm } from '@/features/atm/lib/acceso'
import { ConfigurarGaveta, NuevoAtm, PedirEfectivo } from '@/features/atm/components/FormulariosAtm'

function Gavetas({ id }: { id: number }) {
  const gavetas = useGavetas(id)
  if (gavetas.isPending) return <Cargando texto="Cargando las gavetas…" />
  if (gavetas.isError) return <Aviso tono="error">{mensajeErrorAtm(gavetas.error, 'consultar las gavetas')}</Aviso>
  if (gavetas.data.length === 0) return <Aviso>Este ATM todavía no tiene gavetas configuradas.</Aviso>
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Gavetas del ATM</caption>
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

type Acceso = ReturnType<typeof accesoAtm>

function Fila({ terminal, acceso }: { terminal: Terminal; acceso: Acceso }) {
  const [abierta, setAbierta] = useState(false)
  const [accion, setAccion] = useState<'gaveta' | 'efectivo' | null>(null)
  const [nuevoEstado, setNuevoEstado] = useState<string | null>(null)
  const cambio = useCambiarEstado()
  const gavetas = useGavetas(abierta || accion ? terminal.idATM : null)
  const cerrar = () => setAccion(null)
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-heading">{terminal.codigoATM} <span className="text-sm font-normal text-muted-foreground">· {terminal.tipoTerminal}</span></p>
          <p className="text-sm text-muted-foreground">{terminal.ubicacion ?? 'Sin ubicación'} · Agencia {terminal.idAgencia ?? '—'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {acceso.terminales ? (
            <select
              aria-label={`Estado del ATM ${terminal.codigoATM}`}
              value={terminal.estado}
              disabled={cambio.isPending}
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
          {acceso.pedirEfectivo && <Button variant="outline" size="sm" onClick={() => setAccion('efectivo')}>Pedir efectivo</Button>}
          {acceso.administrarTerminales && <Button variant="outline" size="sm" onClick={() => setAccion('gaveta')}>Configurar gaveta</Button>}
          <Button variant="outline" size="sm" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)}>
            {abierta ? 'Ocultar gavetas' : 'Ver gavetas'}
          </Button>
        </div>
      </div>
      {cambio.isError && <Aviso tono="error" className="mt-3">{mensajeErrorAtm(toApiError(cambio.error), 'cambiar el estado del ATM')}</Aviso>}
      {accion === 'gaveta' && <div className="mt-3"><ConfigurarGaveta terminal={terminal} existentes={gavetas.data ?? []} onListo={cerrar} /></div>}
      {accion === 'efectivo' && <div className="mt-3"><PedirEfectivo terminal={terminal} gavetas={gavetas.data ?? []} onListo={cerrar} /></div>}
      {abierta && <div className="mt-3"><Gavetas id={terminal.idATM} /></div>}
      <DialogoConfirmacion
        abierto={nuevoEstado !== null}
        onAbiertoChange={(a) => !a && setNuevoEstado(null)}
        titulo={`Cambiar el estado del ATM ${terminal.codigoATM}`}
        descripcion={`El ATM pasará a «${ETIQUETA_ESTADO_TERMINAL[nuevoEstado as keyof typeof ETIQUETA_ESTADO_TERMINAL] ?? ''}». Un ATM fuera de servicio deja de atender a los clientes.`}
        textoConfirmar="Cambiar estado"
        destructiva={nuevoEstado !== 'A'}
        procesando={cambio.isPending}
        motivo={{ obligatorio: true, minimo: 5, maximo: MOTIVO_ESTADO_MAX }}
        onConfirmar={(motivo) => cambio.mutate({ id: terminal.idATM, estado: nuevoEstado as string, motivo }, { onSettled: () => setNuevoEstado(null) })}
      />
    </li>
  )
}

export function Terminales({ acceso }: { acceso: Acceso }) {
  const terminales = useTerminales({ pageSize: '50' }, true)
  const [creando, setCreando] = useState(false)
  const alta = acceso.administrarTerminales && (
    creando ? <NuevoAtm onListo={() => setCreando(false)} /> : <div><Button onClick={() => setCreando(true)}>Nuevo ATM</Button></div>
  )
  if (terminales.isPending) return <Cargando texto="Cargando los ATM…" />
  if (terminales.isError && !terminales.data) return <Aviso tono="error">{mensajeErrorAtm(terminales.error, 'consultar los ATM')}</Aviso>
  return (
    <div className="flex flex-col gap-3">
      {alta}
      {terminales.data.items.length === 0 ? (
        <Aviso>Todavía no hay ATM registrados.{acceso.administrarTerminales ? ' Usa «Nuevo ATM» para crear el primero.' : ' Un administrador debe crear el primero.'}</Aviso>
      ) : (
        <ul className="flex flex-col gap-3">
          {terminales.data.items.map((t) => <Fila key={t.idATM} terminal={t} acceso={acceso} />)}
        </ul>
      )}
    </div>
  )
}
