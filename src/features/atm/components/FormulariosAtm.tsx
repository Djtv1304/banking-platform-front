import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'

import { Aviso, Button } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { OBSERVACIONES_SOLICITUD_MAX, TIPOS_TERMINAL, type CrearTerminal, type Gaveta, type Terminal } from '@/features/atm/api/atm.contract'
import { useConfigurarGaveta, useCrearTerminal, usePedirEfectivo } from '@/features/atm/hooks/useAtm'
import { useCanales, useDenominaciones } from '@/features/catalogos/hooks/useCatalogos'
import { listarBovedas } from '@/features/boveda/api/bovedas.api'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'
const panel = 'flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4'

export function NuevoAtm({ onListo }: { onListo: () => void }) {
  const crear = useCrearTerminal()
  const canales = useCanales()
  const [v, setV] = useState({ codigoATM: '', codigoAdquirente: '', tipoTerminal: 'ATM', idCanal: '', idAgencia: '', ubicacion: '', numeroSerieATM: '', fechaInstalacion: '' })
  const poner = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const valido = /^[A-Za-z0-9]{8}$/.test(v.codigoATM) && /^([0-9]{11}|[A-Za-z0-9]{5})$/.test(v.codigoAdquirente) && v.idCanal !== '' && v.fechaInstalacion !== '' && (v.idAgencia === '' || /^\d{3}$/.test(v.idAgencia))
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!valido) return
    const cuerpo: CrearTerminal = {
      codigoATM: v.codigoATM, codigoAdquirente: v.codigoAdquirente, tipoTerminal: v.tipoTerminal as CrearTerminal['tipoTerminal'],
      idCanal: Number(v.idCanal), fechaInstalacion: v.fechaInstalacion,
      ...(v.idAgencia ? { idAgencia: v.idAgencia } : {}), ...(v.ubicacion.trim() ? { ubicacion: v.ubicacion.trim() } : {}), ...(v.numeroSerieATM.trim() ? { numeroSerieATM: v.numeroSerieATM.trim() } : {}),
    }
    crear.mutate(cuerpo, { onSuccess: onListo })
  }
  return (
    <form onSubmit={enviar} className={panel} aria-label="Nuevo ATM">
      <label className="flex flex-col gap-1 text-sm">Código del ATM (8 caracteres)<input value={v.codigoATM} maxLength={8} onChange={poner('codigoATM')} className={campo} /></label>
      <label className="flex flex-col gap-1 text-sm">Código adquirente (11 dígitos o 5 caracteres)<input value={v.codigoAdquirente} maxLength={11} onChange={poner('codigoAdquirente')} className={campo} /></label>
      <label className="flex flex-col gap-1 text-sm">Tipo
        <select value={v.tipoTerminal} onChange={poner('tipoTerminal')} className={campo}>{TIPOS_TERMINAL.map((t) => <option key={t}>{t}</option>)}</select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Canal
        <select value={v.idCanal} onChange={poner('idCanal')} className={campo}><option value="">Elige un canal</option>{canales.data.map((c) => <option key={c.idCanal} value={c.idCanal}>{c.nombreCanal}</option>)}</select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Agencia (3 dígitos, opcional)<input value={v.idAgencia} maxLength={3} onChange={poner('idAgencia')} className={campo} /></label>
      <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm">Ubicación<input value={v.ubicacion} maxLength={200} onChange={poner('ubicacion')} className={campo} /></label>
      <label className="flex flex-col gap-1 text-sm">N.º de serie (opcional)<input value={v.numeroSerieATM} onChange={poner('numeroSerieATM')} className={campo} /></label>
      <label className="flex flex-col gap-1 text-sm">Fecha de instalación<input type="date" value={v.fechaInstalacion} onChange={poner('fechaInstalacion')} className={campo} /></label>
      <Button type="submit" disabled={!valido || crear.isPending}>{crear.isPending ? 'Creando…' : 'Crear ATM'}</Button>
      <Button type="button" variant="outline" onClick={onListo}>Cancelar</Button>
      {crear.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(crear.error, 'crear el ATM')}</Aviso>}
    </form>
  )
}

export function ConfigurarGaveta({ terminal, existentes, onListo }: { terminal: Terminal; existentes: Gaveta[]; onListo: () => void }) {
  const config = useConfigurarGaveta()
  const denominaciones = useDenominaciones()
  const [numero, setNumero] = useState('')
  const [denominacion, setDenominacion] = useState('')
  const [capacidad, setCapacidad] = useState('')
  const [estado, setEstado] = useState<'A' | 'I'>('A')
  const valido = Number(numero) >= 1 && Number(numero) <= 16 && Number.isInteger(Number(numero)) && denominacion !== '' && Number(capacidad) >= 1 && Number.isInteger(Number(capacidad))
  const elegir = (n: string) => {
    setNumero(n)
    const g = existentes.find((x) => String(x.numeroGaveta) === n)
    if (g) { setDenominacion(String(g.idDenominacion)); setCapacidad(String(g.capacidad)); setEstado(g.estado) }
  }
  return (
    <form
      className={panel}
      aria-label={`Configurar gaveta del ATM ${terminal.codigoATM}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (valido) config.mutate({ id: terminal.idATM, numero: Number(numero), cuerpo: { idDenominacion: Number(denominacion), capacidad: Number(capacidad), estado } }, { onSuccess: onListo })
      }}
    >
      <label className="flex flex-col gap-1 text-sm">N.º de gaveta (1 a 16)<input type="number" min="1" max="16" value={numero} onChange={(e) => elegir(e.target.value)} className={`${campo} w-32`} /></label>
      <label className="flex flex-col gap-1 text-sm">Denominación
        <select value={denominacion} onChange={(e) => setDenominacion(e.target.value)} className={campo}><option value="">Elige</option>{denominaciones.data.map((d) => <option key={d.idDenominacion} value={d.idDenominacion}>{d.descripcion}</option>)}</select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Capacidad (piezas)<input type="number" min="1" value={capacidad} onChange={(e) => setCapacidad(e.target.value)} className={`${campo} w-32`} /></label>
      <label className="flex flex-col gap-1 text-sm">Estado
        <select value={estado} onChange={(e) => setEstado(e.target.value as 'A' | 'I')} className={campo}><option value="A">Activa</option><option value="I">Inactiva</option></select>
      </label>
      <Button type="submit" disabled={!valido || config.isPending}>{config.isPending ? 'Guardando…' : 'Guardar gaveta'}</Button>
      <Button type="button" variant="outline" onClick={onListo}>Cancelar</Button>
      {config.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(config.error, 'configurar la gaveta')}</Aviso>}
    </form>
  )
}

export function PedirEfectivo({ terminal, gavetas, onListo }: { terminal: Terminal; gavetas: Gaveta[]; onListo: () => void }) {
  const pedir = usePedirEfectivo()
  const bovedas = useQuery({ queryKey: ['atm', 'bovedas'], queryFn: ({ signal }) => listarBovedas({}, signal) })
  const [tipo, setTipo] = useState<'Abastecimiento' | 'Descarga'>('Abastecimiento')
  const [idBoveda, setIdBoveda] = useState('')
  const [piezas, setPiezas] = useState<Record<number, string>>({})
  const [obs, setObs] = useState('')
  const activas = gavetas.filter((g) => g.estado === 'A')
  const lineas = activas.map((g) => ({ numeroGaveta: g.numeroGaveta, cantidad: Number(piezas[g.numeroGaveta] ?? 0) })).filter((l) => l.cantidad > 0)
  const valido = idBoveda !== '' && lineas.length > 0 && lineas.every((l) => Number.isInteger(l.cantidad))
  if (activas.length === 0) return <Aviso>Configura al menos una gaveta activa antes de pedir efectivo.</Aviso>
  return (
    <form
      className={panel}
      aria-label={`Pedir efectivo para el ATM ${terminal.codigoATM}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (valido) pedir.mutate({ id: terminal.idATM, tipo, cuerpo: { idBoveda: Number(idBoveda), gavetas: lineas, ...(obs.trim() ? { observaciones: obs.trim() } : {}) } }, { onSuccess: onListo })
      }}
    >
      <label className="flex flex-col gap-1 text-sm">Operación
        <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={campo}><option>Abastecimiento</option><option>Descarga</option></select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Bóveda
        <select value={idBoveda} onChange={(e) => setIdBoveda(e.target.value)} className={campo}><option value="">Elige una bóveda</option>{bovedas.data?.map((b) => <option key={b.idBoveda} value={b.idBoveda}>{b.codigoBoveda}</option>)}</select>
      </label>
      {activas.map((g) => (
        <label key={g.idGaveta} className="flex flex-col gap-1 text-sm">Gaveta {g.numeroGaveta} · piezas (máx. {g.capacidad})
          <input type="number" min="0" max={g.capacidad} value={piezas[g.numeroGaveta] ?? ''} onChange={(e) => setPiezas({ ...piezas, [g.numeroGaveta]: e.target.value })} className={`${campo} w-32`} />
        </label>
      ))}
      <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">Observaciones<input value={obs} maxLength={OBSERVACIONES_SOLICITUD_MAX} onChange={(e) => setObs(e.target.value)} className={campo} /></label>
      <Button type="submit" disabled={!valido || pedir.isPending}>{pedir.isPending ? 'Enviando…' : 'Enviar solicitud'}</Button>
      <Button type="button" variant="outline" onClick={onListo}>Cancelar</Button>
      <p className="w-full text-xs text-muted-foreground">Otra persona debe confirmarla (doble custodia); aparece en «Solicitudes de efectivo».</p>
      {pedir.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(pedir.error, 'enviar la solicitud')}</Aviso>}
    </form>
  )
}
