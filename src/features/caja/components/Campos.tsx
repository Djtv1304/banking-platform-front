import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import type { ReactNode } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'

import { Label } from '@/shared/ui'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import { etiquetaAutorizador } from '@/features/caja/lib/dotacion'
import type { AutorizadorDotacion, BovedaDotacion } from '@/features/caja/api/caja.contract'
import { bovedasActivas } from '@/features/caja/lib/dotacion'

/* Campos de los formularios de efectivo de la ventanilla (dotación y devolución) */

const selectClassName =
  'h-[52px] w-full rounded-xl border border-border bg-field px-4 text-base text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 aria-invalid:border-destructive dark:scheme-dark'

export function Campo({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <Label htmlFor={id} className="text-[15px] font-semibold text-heading">
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** Resultado de una consulta de opciones, como la da TanStack Query */
interface ConsultaOpciones<T> {
  data?: readonly T[]
  isFetching: boolean
  isError: boolean
  error: unknown
}

interface CampoSelectorProps {
  id: string
  label: string
  /** Error del formulario; si no hay, se muestra el de la consulta */
  error?: string
  registro: UseFormRegisterReturn
  consulta: Pick<ConsultaOpciones<unknown>, 'isFetching' | 'isError' | 'error'>
  /** Qué se consultaba, para el mensaje de error: «consultar las bóvedas» */
  que: string
  opciones: readonly { valor: string; texto: string }[]
  elegir: string
  ninguno: string
}

function CampoSelector({ id, label, error, registro, consulta, que, opciones, elegir, ninguno }: CampoSelectorProps) {
  const t = useTranslate()
  const language = useLanguage()
  const mensaje = error ?? (consulta.isError ? mensajeErrorCaja(consulta.error, que, false, language) : undefined)
  const vacio = consulta.isFetching ? t('Cargando…') : opciones.length > 0 ? elegir : ninguno
  return (
    <Campo id={id} label={label} error={mensaje}>
      <select
        id={id}
        className={selectClassName}
        disabled={opciones.length === 0}
        aria-invalid={!!error}
        aria-describedby={mensaje ? `${id}-error` : undefined}
        {...registro}
      >
        <option value="">{vacio}</option>
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.texto}
          </option>
        ))}
      </select>
    </Campo>
  )
}

type SelectorProps<T> = Pick<CampoSelectorProps, 'id' | 'label' | 'error' | 'registro'> & { consulta: ConsultaOpciones<T> }

export function SelectorBoveda({ consulta, ...props }: SelectorProps<BovedaDotacion>) {
  const t = useTranslate()
  const opciones = bovedasActivas(consulta.data).map((item) => ({ valor: String(item.idBoveda), texto: `${item.codigoBoveda} · ${item.tipoBoveda}` }))
  return (
    <CampoSelector {...props} consulta={consulta} que="consultar las bóvedas" opciones={opciones} elegir={t("Elige la bóveda")} ninguno={t("Sin bóvedas activas en tu agencia")} />
  )
}

export function SelectorSupervisor({ consulta, ...props }: SelectorProps<AutorizadorDotacion>) {
  const t = useTranslate()
  const lista = consulta.data ?? []
  const opciones = lista.map((item) => ({ valor: String(item.idUsuario), texto: etiquetaAutorizador(item, lista) }))
  return (
    <CampoSelector
      {...props}
      consulta={consulta}
      que="consultar los autorizadores"
      opciones={opciones}
      elegir={t("Elige el autorizador")}
      ninguno={t("Sin supervisores ni administradores activos en tu agencia")}
    />
  )
}
