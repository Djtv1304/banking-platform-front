import { useState } from 'react'

import type { Personal } from '@/features/organizacion/api/comites.contract'
import { inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { MIN_PERSONAL, useBuscarPersonal } from '@/features/organizacion/hooks/useComites'
import { useTranslate } from '@/shared/i18n/use-translate'
import { BuscadorRemoto, ErrorApi } from '@/shared/ui'

/** Persona del personal, buscada en el servidor por nombre; entrega solo su id. */
export function SelectorPersonal({ onChange, ...props }: {
  id: string
  /** Id elegido ('' = nadie) */
  onChange: (idUsuario: string) => void
  invalido?: boolean
  descripcionError?: string
}) {
  const t = useTranslate()
  const [elegida, setElegida] = useState<Personal | null>(null)
  return (
    <BuscadorRemoto
      {...props}
      valor={elegida}
      onCambiar={(persona) => {
        setElegida(persona)
        onChange(persona ? String(persona.idUsuario) : '')
      }}
      useBuscar={useBuscarPersonal}
      minimo={MIN_PERSONAL}
      claveDe={({ idUsuario }) => idUsuario}
      nombreDe={({ nombre }) => nombre}
      mostrar={({ nombre }) => <span className="min-w-0 truncate">{nombre}</span>}
      mostrarError={(error) => <ErrorApi error={error} mensaje={t('No se pudo buscar. Intenta de nuevo.')} />}
      etiqueta={t('Personal')}
      placeholder={t('Nombre de la persona')}
      inputClassName={inputClassName}
      valorClassName={inputClassName}
    />
  )
}
