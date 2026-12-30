import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { BriefcaseBusiness, UserRound, X } from 'lucide-react'

import type { Responsable } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { MIN_BUSQUEDA, useBuscarResponsables } from '@/features/alertas-gestion/hooks/useAlertasGestion'
import { NOMBRE_TIPO } from '@/features/alertas-gestion/lib/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { crearBusquedaProgramada } from '@/shared/lib/busqueda-programada'
import { Input } from '@/shared/ui'

interface Props {
  id: string
  valor: Responsable | null
  onCambiar: (responsable: Responsable | null) => void
  disabled?: boolean
  invalido?: boolean
  descripcionError?: string
}

const ICONO = { usuario: UserRound, cargo: BriefcaseBusiness }

/** Persona o cargo, buscado en el servidor por nombre. Flechas y Enter eligen; Escape cierra la lista. */
export function SelectorResponsable({ id, valor, onCambiar, disabled, invalido, descripcionError }: Props) {
  const t = useTranslate()
  const idLista = useId()
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(-1)
  const [programador] = useState(() => crearBusquedaProgramada(setQ))
  useEffect(() => programador.cancelar, [programador])
  const consulta = useBuscarResponsables(q, abierto && !valor)

  // Al elegir o quitar, el elemento con el foco desaparece: pasa al que ocupa su lugar
  const contenedor = useRef<HTMLDivElement>(null)
  const moverFoco = useRef(false)
  useEffect(() => {
    if (!moverFoco.current) return
    moverFoco.current = false
    contenedor.current?.querySelector<HTMLElement>('button, input')?.focus()
  }, [valor])

  const escrito = texto.trim()
  const corto = escrito.length < MIN_BUSQUEDA
  const buscando = !corto && (escrito !== q || consulta.isFetching)
  const opciones = corto || buscando ? [] : (consulta.data ?? [])

  function limpiar() {
    programador.aplicarAhora('')
    setTexto('')
    setAbierto(false)
    setActivo(-1)
  }

  function elegir(responsable: Responsable) {
    limpiar()
    moverFoco.current = true
    onCambiar(responsable)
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
    const Icono = ICONO[valor.tipo]
    return (
      <div ref={contenedor} className="flex min-h-9 items-center justify-between gap-2 rounded-xl border border-border bg-field px-3 py-1 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <Icono aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 wrap-break-word">{valor.nombre} · {t(NOMBRE_TIPO[valor.tipo])}</span>
        </span>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={t('Quitar a {nombre}', { nombre: valor.nombre })}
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
        placeholder={t('Nombre de la persona o del cargo')}
        className="h-9 rounded-xl"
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
          <ul id={idLista} role="listbox" aria-label={t('Personas y cargos')}>
            {opciones.map((opcion, indice) => {
              const Icono = ICONO[opcion.tipo]
              return (
                <li
                  key={`${opcion.tipo}-${opcion.id}`}
                  id={`${idLista}-${indice}`}
                  role="option"
                  aria-selected={indice === activo}
                  ref={indice === activo ? (nodo) => nodo?.scrollIntoView({ block: 'nearest' }) : undefined}
                  className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 hover:bg-muted', indice === activo && 'bg-muted')}
                  // El foco sigue en el campo hasta elegir
                  onMouseDown={(evento) => evento.preventDefault()}
                  onClick={() => elegir(opcion)}
                >
                  <Icono aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 wrap-break-word">{opcion.nombre} · {t(NOMBRE_TIPO[opcion.tipo])}</span>
                </li>
              )
            })}
          </ul>
          {corto && <p className="px-3 py-2 text-muted-foreground">{t('Escribe al menos {min} caracteres.', { min: MIN_BUSQUEDA })}</p>}
          {buscando && <p role="status" className="px-3 py-2 text-muted-foreground">{t('Buscando…')}</p>}
          {!corto && !buscando && consulta.isError && <p role="alert" className="px-3 py-2 text-destructive">{t('No se pudo buscar. Intenta de nuevo.')}</p>}
          {!corto && !buscando && consulta.data?.length === 0 && <p role="status" className="px-3 py-2 text-muted-foreground">{t('Sin coincidencias.')}</p>}
        </div>
      )}
    </div>
  )
}
