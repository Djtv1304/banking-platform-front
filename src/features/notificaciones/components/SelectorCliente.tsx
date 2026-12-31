import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'

import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { Input } from '@/shared/ui'
import { buscarClientes } from '@/features/notificaciones/api/notificaciones.api'
import type { ClienteEncontrado } from '@/features/notificaciones/api/notificaciones.contract'
import { nombreCliente } from '@/features/notificaciones/lib/presentacion'

const MIN_CARACTERES = 3
const ESPERA_MS = 300

interface Props {
  id: string
  /** Id interno elegido ('' = todos) */
  onChange: (idCliente: string) => void
  /** Tamaño y forma de los campos del formulario que lo usa */
  className?: string
}

/** Elige al cliente por nombre o razón social; entrega solo su id interno. */
export function SelectorCliente({ id, onChange, className }: Props) {
  const t = useTranslate()
  const lista = useId()
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [elegido, setElegido] = useState<ClienteEncontrado | null>(null)
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    const espera = setTimeout(() => setQ(texto.trim()), ESPERA_MS)
    return () => clearTimeout(espera)
  }, [texto])
  const consulta = useQuery({
    queryKey: ['notificaciones', 'clientes', q],
    queryFn: ({ signal }) => buscarClientes(q, signal),
    enabled: q.length >= MIN_CARACTERES && !elegido,
    gcTime: 0,
    retry: false,
  })
  const corto = texto.trim().length < MIN_CARACTERES

  if (elegido) {
    return (
      <div className={cn('flex h-9 items-center justify-between gap-2 rounded-xl border border-border bg-field px-3 text-sm', className)}>
        <span className="truncate">{nombreCliente(elegido)} · {elegido.identificacion}</span>
        <button
          type="button"
          aria-label={t('Quitar cliente')}
          className="text-muted-foreground hover:text-foreground"
          onClick={() => { setElegido(null); setTexto(''); setQ(''); onChange('') }}
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }
  return (
    <div className="relative">
      <Input
        id={id}
        className={className}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={lista}
        aria-autocomplete="list"
        autoComplete="off"
        maxLength={100}
        placeholder={t('Nombre o razón social')}
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true) }}
        onFocus={() => setAbierto(true)}
        onKeyDown={(e) => { if (e.key === 'Escape') setAbierto(false) }}
      />
      {abierto && (
        <ul id={lista} role="listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-border bg-card p-1 text-sm shadow-lg">
          {corto && <li className="px-3 py-2 text-muted-foreground">{t('Escribe al menos {min} caracteres.', { min: MIN_CARACTERES })}</li>}
          {!corto && consulta.isFetching && <li role="status" className="px-3 py-2 text-muted-foreground">{t('Buscando…')}</li>}
          {!corto && consulta.isError && <li role="alert" className="px-3 py-2 text-destructive">{t('No se pudo buscar. Intenta de nuevo.')}</li>}
          {!corto && !consulta.isFetching && consulta.data?.items.length === 0 && (
            <li className="px-3 py-2 text-muted-foreground">{t('Sin coincidencias.')}</li>
          )}
          {!corto && consulta.data?.items.map((c) => (
            <li key={c.idCliente} role="option" aria-selected={false}>
              <button
                type="button"
                className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-muted"
                onClick={() => { setElegido(c); setAbierto(false); onChange(String(c.idCliente)) }}
              >
                <span>{nombreCliente(c)}</span>
                <span className="text-xs text-muted-foreground">{c.identificacion}</span>
              </button>
            </li>
          ))}
          {!corto && consulta.data && consulta.data.total > consulta.data.items.length && (
            <li className="px-3 py-2 text-xs text-muted-foreground">{t('Hay más resultados: afina la búsqueda.')}</li>
          )}
        </ul>
      )}
    </div>
  )
}
