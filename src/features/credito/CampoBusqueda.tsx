import { useEffect, useId, useState } from 'react'

import { ENTRADA } from '@/features/credito/configuracion.campos'
import { errorCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { crearBusquedaProgramada } from '@/shared/lib/busqueda-programada'
import { Input, Label } from '@/shared/ui'

export type OpcionBusqueda = { valor: string; nombre: string; detalle: string; deshabilitada?: boolean }

/** Un solo campo para buscar y elegir (patrón ARIA combobox). Quien lo usa hace la consulta. */
export function CampoBusqueda({ etiqueta, marcador, ayuda, textoBuscando, valor, elegida, q, consultar, opciones, cargando, error, incompleta, aviso, elegir }: {
  etiqueta: string
  marcador: string
  ayuda: string
  textoBuscando: string
  valor: string
  /** Nombre de lo elegido; se muestra mientras no se busca */
  elegida: string
  /** Búsqueda aplicada; `null` con la lista cerrada */
  q: string | null
  consultar: (q: string | null) => void
  opciones: OpcionBusqueda[]
  cargando: boolean
  error?: unknown
  /** Lo escrito todavía no alcanza para buscar */
  incompleta?: boolean
  /** Nota bajo los resultados, p. ej. que hay más */
  aviso?: string | false
  elegir: (opcion: OpcionBusqueda) => void
}) {
  const t = useTranslate()
  const id = useId()
  const [texto, setTexto] = useState<string | null>(null)
  const [activa, setActiva] = useState(-1)
  const [programador] = useState(() => crearBusquedaProgramada(consultar))
  useEffect(() => programador.cancelar, [programador])
  const abierta = texto !== null
  // Los resultados de la búsqueda anterior no corresponden a lo escrito
  const buscando = cargando || (texto ?? '').trim() !== q
  const visibles = abierta && !buscando && !incompleta && !error ? opciones : []

  function abrir() {
    if (abierta) return
    setTexto('')
    programador.aplicarAhora('')
  }
  function cerrar() {
    programador.aplicarAhora(null)
    setTexto(null)
    setActiva(-1)
  }
  function tomar(opcion: OpcionBusqueda) {
    if (opcion.deshabilitada) return
    elegir(opcion)
    cerrar()
  }

  return <div className="grid min-w-0 content-start gap-2">
    <Label htmlFor={id} className="text-sm font-semibold text-heading">{etiqueta}</Label>
    <div className="relative">
    <Input id={id} role="combobox" autoComplete="off" maxLength={100} className={ENTRADA}
      aria-expanded={abierta} aria-controls={`${id}-lista`} aria-autocomplete="list" aria-required aria-describedby={`${id}-ayuda`}
      aria-activedescendant={visibles[activa] ? `${id}-${visibles[activa].valor}` : undefined}
      placeholder={marcador} value={texto ?? elegida}
      onClick={abrir}
      onBlur={cerrar}
      onChange={e => { setTexto(e.target.value); setActiva(-1); programador.programar(e.target.value.trim()) }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          if (!abierta) return abrir()
          if (!visibles.length) return
          const paso = e.key === 'ArrowDown' ? 1 : -1
          setActiva(actual => (actual < 0 && paso < 0 ? visibles.length - 1 : (actual + paso + visibles.length) % visibles.length))
        } else if (e.key === 'Enter' && abierta) {
          // Aquí Enter elige o busca; no envía el formulario
          e.preventDefault()
          if (visibles[activa]) tomar(visibles[activa])
          else programador.aplicarAhora((texto ?? '').trim())
        } else if (e.key === 'Escape' && abierta) cerrar()
      }} />
    {/* Flota: si ocupara sitio, al cerrarse movería el botón que se está pulsando */}
    {abierta && <div role="presentation" className="absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-md" onMouseDown={e => e.preventDefault()}>
      <ul id={`${id}-lista`} role="listbox" aria-label={etiqueta}>
        {visibles.map((opcion, i) => <li key={opcion.valor} id={`${id}-${opcion.valor}`} role="option"
          aria-selected={opcion.valor === valor} aria-disabled={opcion.deshabilitada || undefined}
          ref={i === activa ? nodo => nodo?.scrollIntoView({ block: 'nearest' }) : undefined}
          onClick={() => tomar(opcion)}
          className={cn('flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg px-3 py-2', opcion.deshabilitada ? 'text-muted-foreground' : 'cursor-pointer hover:bg-muted', i === activa && 'bg-muted')}>
          <span className="min-w-0 break-words font-medium">{opcion.nombre}</span>
          <span className="min-w-0 break-all text-xs text-muted-foreground">{opcion.detalle}</span>
        </li>)}
      </ul>
      <div role="status" className="text-sm text-muted-foreground">
        {incompleta ? <p className="px-3 py-2">{ayuda}</p>
          : error ? <p className="px-3 py-2 text-destructive">{errorCredito(t, error)}</p>
          : buscando ? <p className="px-3 py-2">{textoBuscando}</p>
          : !visibles.length ? <p className="px-3 py-2">{t('Sin coincidencias.')}</p>
          : aviso && <p className="px-3 py-2">{aviso}</p>}
      </div>
    </div>}
    </div>
    <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">{ayuda}</p>
  </div>
}
