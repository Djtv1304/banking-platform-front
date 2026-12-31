import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'

import type { Personal } from '@/features/organizacion/api/comites.contract'
import { inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { MIN_PERSONAL, useBuscarPersonal } from '@/features/organizacion/hooks/useComites'
import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { crearBusquedaProgramada } from '@/shared/lib/busqueda-programada'
import { ErrorApi, Input } from '@/shared/ui'

/** Persona del personal, buscada en el servidor por nombre; entrega solo su id. Flechas y Enter eligen; Escape cierra. */
export function SelectorPersonal({ id, onChange, invalido, descripcionError }: {
  id: string
  /** Id elegido ('' = nadie) */
  onChange: (idUsuario: string) => void
  invalido?: boolean
  descripcionError?: string
}) {
  const t = useTranslate()
  const idLista = useId()
  const [elegida, setElegida] = useState<Personal | null>(null)
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(-1)
  const [programador] = useState(() => crearBusquedaProgramada(setQ))
  useEffect(() => programador.cancelar, [programador])
  const consulta = useBuscarPersonal(q, abierto && !elegida)

  // Al elegir o quitar, el elemento con el foco desaparece: pasa al que ocupa su lugar
  const contenedor = useRef<HTMLDivElement>(null)
  const moverFoco = useRef(false)
  useEffect(() => {
    if (!moverFoco.current) return
    moverFoco.current = false
    contenedor.current?.querySelector<HTMLElement>('button, input')?.focus()
  }, [elegida])

  const escrito = texto.trim()
  const corto = escrito.length < MIN_PERSONAL
  const buscando = !corto && (escrito !== q || consulta.isFetching)
  const opciones = corto || buscando ? [] : (consulta.data ?? [])

  function elegir(persona: Personal | null) {
    programador.aplicarAhora('')
    setTexto('')
    setAbierto(false)
    setActivo(-1)
    moverFoco.current = true
    setElegida(persona)
    onChange(persona ? String(persona.idUsuario) : '')
  }

  function alPulsar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'Escape' && abierto) {
      evento.stopPropagation()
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

  if (elegida) {
    return (
      <div ref={contenedor} className={cn('flex items-center justify-between gap-2 border', inputClassName)}>
        <span className="truncate">{elegida.nombre}</span>
        <button id={id} type="button" aria-label={t('Quitar a {nombre}', { nombre: elegida.nombre })} className="text-muted-foreground hover:text-foreground" onClick={() => elegir(null)}>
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
        placeholder={t('Nombre de la persona')}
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
          <ul id={idLista} role="listbox" aria-label={t('Personal')}>
            {opciones.map((opcion, indice) => (
              <li
                key={opcion.idUsuario}
                id={`${idLista}-${indice}`}
                role="option"
                aria-selected={indice === activo}
                ref={indice === activo ? (nodo) => nodo?.scrollIntoView({ block: 'nearest' }) : undefined}
                className={cn('cursor-pointer rounded-lg px-3 py-2 wrap-break-word hover:bg-muted', indice === activo && 'bg-muted')}
                // El foco sigue en el campo hasta elegir
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => elegir(opcion)}
              >
                {opcion.nombre}
              </li>
            ))}
          </ul>
          {corto && <p className="px-3 py-2 text-muted-foreground">{t('Escribe al menos {min} caracteres.', { min: MIN_PERSONAL })}</p>}
          {buscando && <p role="status" className="px-3 py-2 text-muted-foreground">{t('Buscando…')}</p>}
          {!corto && !buscando && consulta.isError && <ErrorApi error={consulta.error} mensaje={t('No se pudo buscar. Intenta de nuevo.')} />}
          {!corto && !buscando && consulta.data?.length === 0 && <p role="status" className="px-3 py-2 text-muted-foreground">{t('Sin coincidencias.')}</p>}
        </div>
      )}
    </div>
  )
}
