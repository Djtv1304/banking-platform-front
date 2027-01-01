import { BriefcaseBusiness, UserRound } from 'lucide-react'

import type { Responsable } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { MIN_BUSQUEDA, useBuscarResponsables } from '@/features/alertas-gestion/hooks/useAlertasGestion'
import { NOMBRE_TIPO } from '@/features/alertas-gestion/lib/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { BuscadorRemoto } from '@/shared/ui'

interface Props {
  id: string
  valor: Responsable | null
  onCambiar: (responsable: Responsable | null) => void
  disabled?: boolean
  invalido?: boolean
  descripcionError?: string
}

const ICONO = { usuario: UserRound, cargo: BriefcaseBusiness }

/** Persona o cargo, buscado en el servidor por nombre. */
export function SelectorResponsable(props: Props) {
  const t = useTranslate()
  return (
    <BuscadorRemoto
      {...props}
      useBuscar={useBuscarResponsables}
      minimo={MIN_BUSQUEDA}
      claveDe={({ tipo, id }) => `${tipo}-${id}`}
      nombreDe={({ nombre }) => nombre}
      mostrar={({ tipo, nombre }) => {
        const Icono = ICONO[tipo]
        return (
          <>
            <Icono aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 wrap-break-word">{nombre} · {t(NOMBRE_TIPO[tipo])}</span>
          </>
        )
      }}
      mostrarError={() => <p role="alert" className="px-3 py-2 text-destructive">{t('No se pudo buscar. Intenta de nuevo.')}</p>}
      etiqueta={t('Personas y cargos')}
      placeholder={t('Nombre de la persona o del cargo')}
      inputClassName="h-9 rounded-xl"
      valorClassName="min-h-9 rounded-xl border-border bg-field px-3 py-1 text-sm"
    />
  )
}
