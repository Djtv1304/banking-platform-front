import { useTranslate } from '@/shared/i18n/use-translate'
import { useId, useState } from 'react'
import { X } from 'lucide-react'

import { Input } from '@/shared/ui'
import { MIN_CARACTERES_USUARIO, useBuscarUsuarios } from '@/features/auditoria/hooks/useBuscarUsuarios'
import type { UsuarioOpcion } from '@/features/auditoria/api/auditoria.contract'

interface Props {
  id: string
  /** Id interno elegido ('' = todos); es lo único que se envía al buscar eventos. */
  onChange: (id: string) => void
}

/** Elige al usuario por nombre, correo o documento; muestra nombre y rol y entrega el id interno. */
export function SelectorUsuario({ id, onChange }: Props) {
  const t = useTranslate()
  const lista = useId()
  const [texto, setTexto] = useState('')
  const [elegido, setElegido] = useState<UsuarioOpcion | null>(null)
  const [abierto, setAbierto] = useState(false)
  const consulta = useBuscarUsuarios(elegido ? '' : texto)
  const demasiado = texto.trim().length < MIN_CARACTERES_USUARIO

  const elegir = (u: UsuarioOpcion) => { setElegido(u); setAbierto(false); onChange(String(u.id)) }
  const limpiar = () => { setElegido(null); setTexto(''); onChange('') }

  if (elegido) {
    return (
      <div className="flex h-9 items-center justify-between gap-2 rounded-xl border border-border bg-field px-3 text-sm">
        <span className="truncate">{elegido.nombre} · {elegido.rol || t('Sin rol')}</span>
        <button type="button" onClick={limpiar} aria-label={t('Quitar usuario')} className="text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
    )
  }
  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={lista}
        aria-autocomplete="list"
        autoComplete="off"
        maxLength={60}
        placeholder={t('Nombre, correo o documento')}
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true) }}
        onFocus={() => setAbierto(true)}
        onKeyDown={(e) => { if (e.key === 'Escape') setAbierto(false) }}
      />
      {abierto && (
        <ul id={lista} role="listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-border bg-card p-1 text-sm shadow-lg">
          {demasiado && <li className="px-3 py-2 text-muted-foreground">{t('Escribe al menos {min} caracteres.', { min: MIN_CARACTERES_USUARIO })}</li>}
          {!demasiado && consulta.isFetching && <li role="status" className="px-3 py-2 text-muted-foreground">{t('Buscando…')}</li>}
          {!demasiado && consulta.isError && <li role="alert" className="px-3 py-2 text-destructive">{t('No se pudo buscar. Intenta de nuevo.')}</li>}
          {!demasiado && consulta.data && !consulta.isFetching && consulta.data.items.length === 0 && (
            <li className="px-3 py-2 text-muted-foreground">{t('Sin coincidencias.')}</li>
          )}
          {!demasiado && consulta.data?.items.map((u) => (
            <li key={u.id} role="option" aria-selected={false}>
              <button type="button" onClick={() => elegir(u)} className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-muted">
                <span>{u.nombre}</span>
                <span className="text-xs text-muted-foreground">{u.rol || t('Sin rol')}{u.agencia ? ` · ${t('Agencia')} ${u.agencia}` : ''}</span>
              </button>
            </li>
          ))}
          {!demasiado && consulta.data && consulta.data.total > consulta.data.items.length && (
            <li className="px-3 py-2 text-xs text-muted-foreground">{t('Hay más resultados: afina la búsqueda.')}</li>
          )}
        </ul>
      )}
    </div>
  )
}
