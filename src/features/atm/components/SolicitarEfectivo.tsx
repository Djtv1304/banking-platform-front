import { Input as CampoNumerico } from '@/shared/ui'
import { useState, type FormEvent } from 'react'

import { Aviso, Button } from '@/shared/ui'
import { useBovedas } from '@/features/boveda'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { OBSERVACIONES_SOLICITUD_MAX, type Gaveta, type Terminal } from '@/features/atm/api/atm.contract'
import { useSolicitarEfectivo } from '@/features/atm/hooks/useAtm'
import { formatearMonto } from '@/features/atm/lib/acceso'
import { armarSolicitud } from '@/features/atm/lib/formularios'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'
const etiqueta = 'flex flex-col gap-1 text-sm'
const SIN_FILTROS: Record<string, string> = {}

/** Pide abastecer o descargar el ATM; queda pendiente hasta que otra persona confirme */
export function SolicitarEfectivo({ terminal, gavetas, enDescarga }: { terminal: Terminal; gavetas: Gaveta[]; enDescarga: Map<number, number> }) {
  const bovedas = useBovedas(SIN_FILTROS, true)
  const solicitar = useSolicitarEfectivo()
  const [tipo, setTipo] = useState<'Abastecimiento' | 'Descarga'>('Abastecimiento')
  const [idBoveda, setIdBoveda] = useState('')
  const [piezas, setPiezas] = useState<Record<number, string>>({})
  const [observaciones, setObservaciones] = useState('')
  const propias = (bovedas.data ?? []).filter((b) => !terminal.idAgencia || b.idAgencia === terminal.idAgencia)
  const cuerpo = armarSolicitud(idBoveda, piezas, observaciones)
  const excedidas = tipo === 'Descarga' ? gavetas.filter((g) => g.estado === 'A' && Number(piezas[g.numeroGaveta] || 0) > g.cantidadActual - (enDescarga.get(g.numeroGaveta) ?? 0)) : []
  const excede = excedidas.length > 0
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (cuerpo && !excede) {
      solicitar.mutate({ id: terminal.idATM, tipo, cuerpo }, { onSuccess: () => { setPiezas({}); setObservaciones(''); setIdBoveda('') } })
    }
  }
  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3" aria-label="Solicitar efectivo">
      <label className={etiqueta}>Operación
        <select value={tipo} onChange={(e) => setTipo(e.target.value as 'Abastecimiento' | 'Descarga')} className={campo}>
          <option value="Abastecimiento">Abastecer</option>
          <option value="Descarga">Descargar</option>
        </select>
      </label>
      <label className={etiqueta}>Bóveda
        <select value={idBoveda} onChange={(e) => setIdBoveda(e.target.value)} className={campo}>
          <option value="">Elige una bóveda</option>
          {propias.map((b) => <option key={b.idBoveda} value={b.idBoveda}>{b.codigoBoveda}</option>)}
        </select>
      </label>
      {gavetas.filter((g) => g.estado === 'A').map((g) => (
        <label key={g.idGaveta} className={etiqueta}>Gaveta {g.numeroGaveta} · {formatearMonto(g.valor)} (piezas)
          <CampoNumerico
            type="number"
            min="0"
            value={piezas[g.numeroGaveta] ?? ''}
            onChange={(e) => setPiezas((actual) => ({ ...actual, [g.numeroGaveta]: e.target.value }))}
            className={campo}
          />
        </label>
      ))}
      <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">Observaciones
        <input value={observaciones} maxLength={OBSERVACIONES_SOLICITUD_MAX} onChange={(e) => setObservaciones(e.target.value)} className={campo} />
      </label>
      <Button type="submit" disabled={!cuerpo || excede || solicitar.isPending}>{solicitar.isPending ? 'Enviando…' : 'Enviar solicitud'}</Button>
      {excede && <Aviso tono="error" className="w-full">{excedidas.map((g) => `Gaveta ${g.numeroGaveta}: solo hay ${g.cantidadActual - (enDescarga.get(g.numeroGaveta) ?? 0)} piezas sin comprometer en descargas pendientes.`).join(' ')}</Aviso>}
      {solicitar.isSuccess && <Aviso className="w-full">Solicitud n.º {solicitar.data.idSolicitud} registrada. Debe confirmarla otra persona en «Solicitudes de efectivo».</Aviso>}
      {bovedas.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(bovedas.error, 'consultar las bóvedas')}</Aviso>}
      {solicitar.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(solicitar.error, 'solicitar el efectivo')}</Aviso>}
    </form>
  )
}
