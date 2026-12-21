import { Input as CampoNumerico } from '@/shared/ui'
import { useState, type FormEvent } from 'react'

import { Aviso, Button } from '@/shared/ui'
import { useDenominaciones } from '@/features/catalogos'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { MAX_GAVETAS, type Gaveta } from '@/features/atm/api/atm.contract'
import { useConfigurarGaveta } from '@/features/atm/hooks/useAtm'
import { formatearMonto } from '@/features/atm/lib/acceso'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'
const etiqueta = 'flex flex-col gap-1 text-sm'

/** Alta o cambio de una gaveta (solo ADMIN). Elegir un número ya usado carga sus datos */
export function ConfigurarGaveta({ idATM, gavetas }: { idATM: number; gavetas: Gaveta[] }) {
  const denominaciones = useDenominaciones()
  const configurar = useConfigurarGaveta()
  const [numero, setNumero] = useState('')
  const [denominacion, setDenominacion] = useState('')
  const [capacidad, setCapacidad] = useState('')
  const [estado, setEstado] = useState<'A' | 'I'>('A')
  const elegir = (valor: string) => {
    setNumero(valor)
    const actual = gavetas.find((g) => g.numeroGaveta === Number(valor))
    setDenominacion(actual?.idDenominacion ? String(actual.idDenominacion) : '')
    setCapacidad(actual ? String(actual.capacidad) : '')
    setEstado(actual?.estado ?? 'A')
  }
  const valido = numero !== '' && denominacion !== '' && /^\d+$/.test(capacidad) && Number(capacidad) >= 1 && Number(capacidad) <= 100000
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (valido) configurar.mutate({ id: idATM, numero: Number(numero), cuerpo: { idDenominacion: Number(denominacion), capacidad: Number(capacidad), estado } })
  }
  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3" aria-label="Configurar gaveta">
      <label className={etiqueta}>Gaveta
        <select value={numero} onChange={(e) => elegir(e.target.value)} className={campo}>
          <option value="">Elige</option>
          {Array.from({ length: MAX_GAVETAS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className={etiqueta}>Billete
        <select value={denominacion} onChange={(e) => setDenominacion(e.target.value)} className={campo}>
          <option value="">Elige</option>
          {denominaciones.data.filter((d) => d.tipoPieza === 'Billete').map((d) => (
            <option key={d.idDenominacion} value={d.idDenominacion}>{formatearMonto(d.valor)}</option>
          ))}
        </select>
      </label>
      <label className={etiqueta}>Capacidad (piezas)
        <CampoNumerico type="number" min="1" max="100000" value={capacidad} onChange={(e) => setCapacidad(e.target.value)} className={campo} />
      </label>
      <label className={etiqueta}>Estado
        <select value={estado} onChange={(e) => setEstado(e.target.value as 'A' | 'I')} className={campo}>
          <option value="A">Activa</option>
          <option value="I">Inactiva</option>
        </select>
      </label>
      <Button type="submit" variant="outline" disabled={!valido || configurar.isPending}>
        {configurar.isPending ? 'Guardando…' : 'Guardar gaveta'}
      </Button>
      {configurar.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(configurar.error, 'configurar la gaveta')}</Aviso>}
    </form>
  )
}
