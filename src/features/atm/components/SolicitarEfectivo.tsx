import { useAtmText, localError } from '@/features/atm/lib/use-atm-text'
import { Input as CampoNumerico } from '@/shared/ui'
import { useState, type FormEvent } from 'react'

import { Aviso, Button } from '@/shared/ui'
import { useBovedas } from '@/features/boveda'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { OBSERVACIONES_SOLICITUD_MAX, type Gaveta, type Terminal } from '@/features/atm/api/atm.contract'
import { useSolicitarEfectivo } from '@/features/atm/hooks/useAtm'
import { armarSolicitud } from '@/features/atm/lib/formularios'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'
const etiqueta = 'flex flex-col gap-1 text-sm'
const SIN_FILTROS: Record<string, string> = {}

/** Pide abastecer o descargar el ATM; queda pendiente hasta que otra persona confirme */
export function SolicitarEfectivo({ terminal, gavetas, enDescarga }: { terminal: Terminal; gavetas: Gaveta[]; enDescarga: Map<number, number> }) {
  const { t, formatearMonto } = useAtmText()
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
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3" aria-label={t('Solicitar efectivo')}>
      <label className={etiqueta}>{t('Operación')}
        <select value={tipo} onChange={(e) => setTipo(e.target.value as 'Abastecimiento' | 'Descarga')} className={campo}>
          <option value="Abastecimiento">{t('Abastecer')}</option>
          <option value="Descarga">{t('Descargar')}</option>
        </select>
      </label>
      <label className={etiqueta}>{t('Bóveda')}
        <select value={idBoveda} onChange={(e) => setIdBoveda(e.target.value)} className={campo}>
          <option value="">{t('Elige una bóveda')}</option>
          {propias.map((b) => <option key={b.idBoveda} value={b.idBoveda}>{b.codigoBoveda}</option>)}
        </select>
      </label>
      {gavetas.filter((g) => g.estado === 'A').map((g) => (
        <label key={g.idGaveta} className={etiqueta}>{t('Gaveta')} {g.numeroGaveta} · {formatearMonto(g.valor)} {t('(piezas)')}
          <CampoNumerico
            type="number"
            min="0"
            value={piezas[g.numeroGaveta] ?? ''}
            onChange={(e) => setPiezas((actual) => ({ ...actual, [g.numeroGaveta]: e.target.value }))}
            className={campo}
          />
        </label>
      ))}
      <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">{t('Observaciones')}
        <input value={observaciones} maxLength={OBSERVACIONES_SOLICITUD_MAX} onChange={(e) => setObservaciones(e.target.value)} className={campo} />
      </label>
      <Button type="submit" disabled={!cuerpo || excede || solicitar.isPending}>{solicitar.isPending ? t('Enviando…') : t('Enviar solicitud')}</Button>
      {excede && <Aviso tono="error" className="w-full">{excedidas.map((g) => t('Gaveta {numero}: solo hay {cantidad} piezas sin comprometer en descargas pendientes.', { numero: g.numeroGaveta, cantidad: g.cantidadActual - (enDescarga.get(g.numeroGaveta) ?? 0) })).join(' ')}</Aviso>}
      {solicitar.isSuccess && <Aviso className="w-full">{t('Solicitud n.º {id} registrada. Debe confirmarla otra persona en «Solicitudes de efectivo».', { id: solicitar.data.idSolicitud })}</Aviso>}
      {bovedas.isError && <Aviso tono="error" className="w-full">{localError(bovedas.error, t('consultar las bóvedas'), mensajeErrorAtm, t)}</Aviso>}
      {solicitar.isError && <Aviso tono="error" className="w-full">{localError(solicitar.error, t('solicitar el efectivo'), mensajeErrorAtm, t)}</Aviso>}
    </form>
  )
}
