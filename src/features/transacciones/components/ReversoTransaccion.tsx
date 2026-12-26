import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { toApiError } from '@/shared/api'
import { useState, type FormEvent } from 'react'

import { Button, Label, Textarea } from '@/shared/ui'
import { MOTIVO_REVERSO_MAX, reversoSchema, type Transaccion } from '@/features/transacciones/api/transacciones.contract'
import { useReversarTransaccion } from '@/features/transacciones/hooks/useTransacciones'
import { mensajeError } from '@/features/transacciones/lib/transacciones'

interface ReversoTransaccionProps {
  idTransaccion: number
  onReversada: (espejo: Transaccion | null) => void
}

/** TRX-03 · El supervisor reversa un pago de crédito (E9-09) con un motivo que queda en la auditoría */
export function ReversoTransaccion({ idTransaccion, onReversada }: ReversoTransaccionProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState(false)
  const reversar = useReversarTransaccion(idTransaccion)

  if (reversar.isError && ['TRANSACCION_YA_REVERSADA', 'YA_REVERSADA'].includes(toApiError(reversar.error).code)) {
    return <ErrorApi error={reversar.error} mensaje={t('Esta transacción ya fue reversada.')} />
  }

  if (!abierto) {
    return (
      <Button variant="outline" className="w-fit" onClick={() => setAbierto(true)}>
        {t('Reversar')}
      </Button>
    )
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (reversar.isPending) return
    const body = reversoSchema.safeParse({ motivo })
    if (!body.success) {
      setError(true)
      return
    }
    setError(false)
    reversar.mutate(body.data, { onSuccess: onReversada })
  }

  const idCampo = `motivo-reverso-${idTransaccion}`
  return (
    <form className="grid gap-3 rounded-2xl border border-border p-4" onSubmit={enviar} aria-label={t('Reverso de la transacción')}>
      <div className="grid gap-1.5">
        <Label htmlFor={idCampo}>{t('Motivo del reverso')}</Label>
        <Textarea
          id={idCampo}
          value={motivo}
          maxLength={MOTIVO_REVERSO_MAX}
          rows={3}
          onChange={(evento) => {
            setMotivo(evento.target.value)
            setError(false)
          }}
          aria-invalid={!!error}
          aria-describedby={error ? `${idCampo}-error` : undefined}
        />
        {error && (
          <p id={`${idCampo}-error`} className="text-sm text-destructive">
            {t('Escribe el motivo del reverso.')}
          </p>
        )}
      </div>
      {reversar.isError && <ErrorApi error={reversar.error} mensaje={mensajeError(reversar.error, 'reversar', idioma)} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" disabled={reversar.isPending}>
          {reversar.isPending ? t('Reversando…') : t('Confirmar reverso')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={reversar.isPending}
          onClick={() => {
            setAbierto(false)
            setMotivo('')
            setError(false)
            reversar.reset()
          }}
        >
          {t('Cancelar')}
        </Button>
      </div>
    </form>
  )
}
