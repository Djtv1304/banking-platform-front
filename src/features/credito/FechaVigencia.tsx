import { useId, useState } from 'react'

import { ENTRADA } from '@/features/credito/configuracion.campos'
import { fechaAdmitida, useFechaCorta } from '@/features/credito/fechas'
import { useTranslate } from '@/shared/i18n/use-translate'
import { FechaInput } from '@/shared/ui'

/** Fecha en orden día, mes y año, igual en cualquier navegador; guarda ISO para el contrato. */
export function FechaVigencia({ etiqueta, valor, cambiar, minima, opcional = false }: {
  etiqueta: string
  valor: string
  cambiar: (valor: string) => void
  minima?: string
  opcional?: boolean
}) {
  const t = useTranslate()
  const corta = useFechaCorta()
  const id = useId()
  const [salio, setSalio] = useState(false)
  const error = salio && !(opcional && !valor) && !fechaAdmitida(valor, minima)
  return <div className="grid min-w-0 content-start gap-1">
    <FechaInput id={id} label={etiqueta} value={valor} onChange={cambiar} onBlur={() => setSalio(true)} soloDigitos required={!opcional}
      invalid={error} errorId={error ? `${id}-error` : undefined} inputClassName={ENTRADA} />
    {error && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
      {minima ? t('Escribe una fecha válida en formato dd/mm/aaaa desde el {fecha}.', { fecha: corta(minima) }) : t('Ingresa una fecha válida.')}
    </p>}
  </div>
}
