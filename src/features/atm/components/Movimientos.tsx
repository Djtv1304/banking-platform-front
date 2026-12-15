import { useState } from 'react'

import { Aviso, Button, Cargando } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { ETIQUETA_TIPO_MOVIMIENTO, TIPOS_MOVIMIENTO } from '@/features/atm/api/atm.contract'
import { useMovimientosTerminal, useTerminales } from '@/features/atm/hooks/useAtm'
import { formatearMonto } from '@/features/atm/lib/acceso'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'
const TAMANO = 20

/** Transacciones del cajero (solo lectura). El reverso lo inicia el terminal; el personal no lo registra aquí. */
export function Movimientos() {
  const terminales = useTerminales({ pageSize: '100' }, true)
  const [idATM, setIdATM] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [tipo, setTipo] = useState('')
  const [estado, setEstado] = useState('')
  const [pagina, setPagina] = useState(1)
  const id = idATM === '' ? null : Number(idATM)
  const params: Record<string, string> = { page: String(pagina), pageSize: String(TAMANO) }
  if (desde) params.desde = desde
  if (hasta) params.hasta = hasta
  if (tipo) params.tipo = tipo
  if (estado.trim()) params.estado = estado.trim()
  const movimientos = useMovimientosTerminal(id, params)
  const cambiar = (poner: (v: string) => void) => (v: string) => {
    poner(v)
    setPagina(1)
  }
  const total = movimientos.data?.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / TAMANO))
  return (
    <div className="flex flex-col gap-3">
      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4" onSubmit={(e) => e.preventDefault()}>
        <label className="flex flex-col gap-1 text-sm">ATM
          <select value={idATM} onChange={(e) => cambiar(setIdATM)(e.target.value)} className={campo}>
            <option value="">Elige un ATM</option>
            {terminales.data?.items.map((t) => <option key={t.idATM} value={t.idATM}>{t.codigoATM}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">Desde
          <input type="date" value={desde} onChange={(e) => cambiar(setDesde)(e.target.value)} className={campo} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Hasta
          <input type="date" value={hasta} onChange={(e) => cambiar(setHasta)(e.target.value)} className={campo} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Tipo
          <select value={tipo} onChange={(e) => cambiar(setTipo)(e.target.value)} className={campo}>
            <option value="">Todos</option>
            {TIPOS_MOVIMIENTO.map((t) => <option key={t} value={t}>{ETIQUETA_TIPO_MOVIMIENTO[t]}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">Estado
          <input value={estado} maxLength={30} placeholder="Completada" onChange={(e) => cambiar(setEstado)(e.target.value)} className={campo} />
        </label>
      </form>
      {id === null && <Aviso>Elige un ATM para ver sus movimientos.</Aviso>}
      {id !== null && movimientos.isPending && <Cargando texto="Cargando los movimientos…" />}
      {id !== null && movimientos.isError && !movimientos.data && <Aviso tono="error">{mensajeErrorAtm(movimientos.error, 'consultar los movimientos')}</Aviso>}
      {movimientos.data && (movimientos.data.items.length === 0 ? (
        <Aviso>No hay movimientos con esos filtros.</Aviso>
      ) : (
        <>
          <table className="w-full text-sm">
            <caption className="sr-only">Movimientos del ATM</caption>
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-3">Fecha</th>
                <th className="py-1 pr-3">Comprobante</th>
                <th className="py-1 pr-3">Tipo</th>
                <th className="py-1 pr-3">Estado</th>
                <th className="py-1 pr-3">Tarjeta</th>
                <th className="py-1 text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              {movimientos.data.items.map((m) => (
                <tr key={m.idTransaccion} className="border-t border-border">
                  <td className="py-1 pr-3">{new Date(m.fechaHoraSistema).toLocaleString('es-EC')}</td>
                  <td className="py-1 pr-3">{m.numeroComprobante}</td>
                  <td className="py-1 pr-3">{m.tipoOperacion === 'Reverso' ? 'Reverso' : (ETIQUETA_TIPO_MOVIMIENTO[m.tipoTransaccion as keyof typeof ETIQUETA_TIPO_MOVIMIENTO] ?? m.tipoTransaccion)}</td>
                  <td className="py-1 pr-3">{m.estado}</td>
                  <td className="py-1 pr-3 tabular-nums">{m.tarjeta ?? '—'}</td>
                  <td className="py-1 text-right tabular-nums">{formatearMonto(m.monto)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center gap-3 text-sm">
            <Button variant="outline" size="sm" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</Button>
            <span>Página {pagina} de {paginas} · {total} movimientos</span>
            <Button variant="outline" size="sm" disabled={pagina >= paginas} onClick={() => setPagina((p) => p + 1)}>Siguiente</Button>
          </div>
        </>
      ))}
    </div>
  )
}
