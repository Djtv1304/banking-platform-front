import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { crearBusquedaProgramada } from '@/shared/lib/busqueda-programada'
import { Input } from '@/shared/ui/input'

interface Consulta<T> {
  data?: T[]
  isFetching: boolean
  isError: boolean
  error: unknown
}

interface Props<T> {
  id: string
  valor: T | null
  onCambiar: (opcion: T | null) => void
  /** Hook de la consulta: se llama en cada pintado */
  useBuscar: (q: string, activa: boolean) => Consulta<T>
  minimo: number
  claveDe: (opcion: T) => string | number
  nombreDe: (opcion: T) => string
  mostrar: (opcion: T) => ReactNode
  mostrarError: (error: unknown) => ReactNode
  /** Nombre accesible de la lista */
  etiqueta: string
  placeholder: string
  inputClassName: string
  valorClassName: string
  disabled?: boolean
  invalido?: boolean
  descripcionError?: string
}

/** Una opción buscada en el servidor por nombre. Flechas y Enter eligen; Escape cierra la lista. */
export function BuscadorRemoto<T>({
  id, valor, onCambiar, useBuscar, minimo, claveDe, nombreDe, mostrar, mostrarError, etiqueta, placeholder, inputClassName, valorClassName,
  disabled, invalido, descripcionError,
}: Props<T>) {
  const t = useTranslate()
  const idLista = useId()
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(-1)
  const [programador] = useState(() => crearBusquedaProgramada(setQ))
  useEffect(() => programador.cancelar, [programador])
  const consulta = useBuscar(q, abierto && !valor)

  // Al elegir o quitar, el elemento con el foco desaparece: pasa al que ocupa su lugar
  const contenedor = useRef<HTMLDivElement>(null)
  const moverFoco = useRef(false)
  useEffect(() => {
    if (!moverFoco.current) return
    moverFoco.current = false
    contenedor.current?.querySelector<HTMLElement>('button, input')?.focus()
  }, [valor])

  const escrito = texto.trim()
  const corto = escrito.length < minimo
  const buscando = !corto && (escrito !== q || consulta.isFetching)
  const opciones = corto || buscando ? [] : (consulta.data ?? [])

  function elegir(opcion: T) {
    programador.aplicarAhora('')
    setTexto('')
    setAbierto(false)
    setActivo(-1)
    moverFoco.current = true
    onCambiar(opcion)
  }

  function alPulsar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'Escape' && abierto) {
      setAbierto(false)
    } else if (evento.key === 'Enter') {
      evento.preventDefault()
      if (abierto && opciones[activo]) elegir(opciones[activo])
    } else if ((evento.key === 'ArrowDown' || evento.key === 'ArrowUp') && opciones.length) {
      evento.preventDefault()
      setAbierto(true)
      setActivo((actual) => evento.key === 'ArrowDown' ? (actual + 1) % opciones.length : (Math.max(actual, 0) - 1 + opciones.length) % opciones.length)
    }
  }

  if (valor) {
    return (
      <div ref={contenedor} className={cn('flex items-center justify-between gap-2 border', valorClassName)}>
        <span className="flex min-w-0 items-center gap-2">{mostrar(valor)}</span>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={t('Quitar a {nombre}', { nombre: nombreDe(valor) })}
          className="rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => {
            moverFoco.current = true
            onCambiar(null)
          }}
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div ref={contenedor} className="relative" onBlur={(evento) => { if (!evento.currentTarget.contains(evento.relatedTarget)) setAbierto(false) }}>
      <Input
        id={id}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && opciones[activo] ? `${idLista}-${activo}` : undefined}
        aria-invalid={invalido || undefined}
        aria-describedby={descripcionError}
        autoComplete="off"
        maxLength={100}
        disabled={disabled}
        placeholder={placeholder}
        className={inputClassName}
        value={texto}
        onChange={(evento) => {
          setTexto(evento.target.value)
          setAbierto(true)
          setActivo(-1)
          programador.programar(evento.target.value.trim())
        }}
        onFocus={() => setAbierto(true)}
        onKeyDown={alPulsar}
      />
      {abierto && (
        <div className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-border bg-card p-1 text-sm shadow-lg">
          <ul id={idLista} role="listbox" aria-label={etiqueta}>
            {opciones.map((opcion, indice) => (
              <li
                key={claveDe(opcion)}
                id={`${idLista}-${indice}`}
                role="option"
                aria-selected={indice === activo}
                ref={indice === activo ? (nodo) => nodo?.scrollIntoView({ block: 'nearest' }) : undefined}
                className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 hover:bg-muted', indice === activo && 'bg-muted')}
                // El foco sigue en el campo hasta elegir
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => elegir(opcion)}
              >
                {mostrar(opcion)}
              </li>
            ))}
          </ul>
          {corto && <p className="px-3 py-2 text-muted-foreground">{t('Escribe al menos {min} caracteres.', { min: minimo })}</p>}
          {buscando && <p role="status" className="px-3 py-2 text-muted-foreground">{t('Buscando…')}</p>}
          {!corto && !buscando && consulta.isError && mostrarError(consulta.error)}
          {!corto && !buscando && consulta.data?.length === 0 && <p role="status" className="px-3 py-2 text-muted-foreground">{t('Sin coincidencias.')}</p>}
        </div>
      )}
    </div>
  )
}
