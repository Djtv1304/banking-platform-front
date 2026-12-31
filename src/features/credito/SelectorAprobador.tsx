import { useEffect, useId, useState } from 'react'

import { ENTRADA } from '@/features/credito/configuracion.campos'
import { errorCredito } from '@/features/credito/presentacion'
import { nombreCompleto, useUsuario, useUsuarios } from '@/features/usuarios'
import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { crearBusquedaProgramada } from '@/shared/lib/busqueda-programada'
import { Input, Label } from '@/shared/ui'

/** Un solo campo para buscar y elegir (patrón ARIA combobox). `yaElegidas` se muestran, pero no se pueden repetir. */
export function SelectorAprobador({ etiqueta, valor, cambiar, yaElegidas }: {
  etiqueta: string
  valor: string
  cambiar: (valor: string) => void
  yaElegidas: ReadonlySet<string>
}) {
  const t = useTranslate()
  const id = useId()
  // `null`: no se está buscando y el campo muestra a la persona elegida
  const [texto, setTexto] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [activa, setActiva] = useState(-1)
  const [programador] = useState(() => crearBusquedaProgramada(setQ))
  useEffect(() => programador.cancelar, [programador])
  const abierta = texto !== null
  const lista = useUsuarios({ page: '1', pageSize: '20', estado: 'Activo', ...(q ? { q } : {}) }, abierta)
  const guardada = useUsuario(valor ? Number(valor) : null, true)
  const personas = (lista.data?.items ?? []).map(u => ({ valor: String(u.idUsuario), nombre: nombreCompleto(u), usuario: u.username }))
  const elegida = valor ? personas.find(p => p.valor === valor)?.nombre ?? (guardada.data ? nombreCompleto(guardada.data) : t('Usuario #{id}', { id: valor })) : ''
  // Los resultados de la búsqueda anterior no corresponden a lo escrito
  const buscando = lista.isPending || lista.isPlaceholderData || (texto ?? '').trim() !== q

  function cerrar() {
    programador.aplicarAhora('')
    setTexto(null)
    setActiva(-1)
  }
  function elegir(persona: { valor: string }) {
    if (yaElegidas.has(persona.valor)) return
    cambiar(persona.valor)
    cerrar()
  }

  return <div className="grid min-w-0 content-start gap-2">
    <Label htmlFor={id} className="text-sm font-semibold text-heading">{etiqueta}</Label>
    <div className="relative">
    <Input id={id} role="combobox" autoComplete="off" maxLength={100} className={ENTRADA}
      aria-expanded={abierta} aria-controls={`${id}-lista`} aria-autocomplete="list" aria-required aria-describedby={`${id}-ayuda`}
      aria-activedescendant={abierta && !buscando && personas[activa] ? `${id}-${personas[activa].valor}` : undefined}
      placeholder={t('Buscar por nombre o usuario')} value={texto ?? elegida}
      onClick={() => setTexto(actual => actual ?? '')}
      onBlur={cerrar}
      onChange={e => { setTexto(e.target.value); setActiva(-1); programador.programar(e.target.value.trim()) }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          if (!abierta) return setTexto('')
          if (buscando || !personas.length) return
          const paso = e.key === 'ArrowDown' ? 1 : -1
          setActiva(actual => (actual < 0 && paso < 0 ? personas.length - 1 : (actual + paso + personas.length) % personas.length))
        } else if (e.key === 'Enter' && abierta) {
          // Aquí Enter elige o busca; no envía el formulario
          e.preventDefault()
          if (!buscando && personas[activa]) elegir(personas[activa])
          else programador.aplicarAhora((texto ?? '').trim())
        } else if (e.key === 'Escape' && abierta) cerrar()
      }} />
    {/* Flota: si ocupara sitio, al cerrarse movería el botón que se está pulsando */}
    {abierta && <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-md" onMouseDown={e => e.preventDefault()}>
      <ul id={`${id}-lista`} role="listbox" aria-label={etiqueta}>
        {!buscando && personas.map((p, i) => {
          const repetida = yaElegidas.has(p.valor)
          return <li key={p.valor} id={`${id}-${p.valor}`} role="option" aria-selected={p.valor === valor} aria-disabled={repetida || undefined}
            ref={i === activa ? nodo => nodo?.scrollIntoView({ block: 'nearest' }) : undefined}
            onClick={() => elegir(p)}
            className={cn('flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg px-3 py-2', repetida ? 'text-muted-foreground' : 'cursor-pointer hover:bg-muted', i === activa && 'bg-muted')}>
            <span className="min-w-0 break-words font-medium">{p.nombre}</span>
            <span className="min-w-0 break-all text-xs text-muted-foreground">{repetida ? t('Ya está en la lista') : p.usuario}</span>
          </li>
        })}
      </ul>
      <div role="status" className="text-sm text-muted-foreground">
        {lista.isError ? <p className="px-3 py-2 text-destructive">{errorCredito(t, lista.error)}</p>
          : buscando ? <p className="px-3 py-2">{t('Buscando personas…')}</p>
          : !personas.length ? <p className="px-3 py-2">{t('Sin coincidencias.')}</p>
          : lista.data && lista.data.total > personas.length && <p className="px-3 py-2">{t('Hay más personas: busca por nombre.')}</p>}
      </div>
    </div>}
    </div>
    <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">{t('Busca por nombre o usuario y elige un resultado.')}</p>
  </div>
}
