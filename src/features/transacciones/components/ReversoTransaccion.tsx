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
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string>()
  const reversar = useReversarTransaccion(idTransaccion)

  if (reversar.isError && ['TRANSACCION_YA_REVERSADA', 'YA_REVERSADA'].includes(toApiError(reversar.error).code)) {
    return <ErrorApi error={reversar.error} mensaje="Esta transacción ya fue reversada." />
  }

  if (!abierto) {
    return (
      <Button variant="outline" className="w-fit" onClick={() => setAbierto(true)}>
        Reversar
      </Button>
    )
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (reversar.isPending) return
    const body = reversoSchema.safeParse({ motivo })
    if (!body.success) {
      setError('Escribe el motivo del reverso.')
      return
    }
    setError(undefined)
    reversar.mutate(body.data, { onSuccess: onReversada })
  }

  const idCampo = `motivo-reverso-${idTransaccion}`
  return (
    <form className="grid gap-3 rounded-2xl border border-border p-4" onSubmit={enviar} aria-label="Reverso de la transacción">
      <div className="grid gap-1.5">
        <Label htmlFor={idCampo}>Motivo del reverso</Label>
        <Textarea
          id={idCampo}
          value={motivo}
          maxLength={MOTIVO_REVERSO_MAX}
          rows={3}
          onChange={(evento) => {
            setMotivo(evento.target.value)
            setError(undefined)
          }}
          aria-invalid={!!error}
          aria-describedby={error ? `${idCampo}-error` : undefined}
        />
        {error && (
          <p id={`${idCampo}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {reversar.isError && <ErrorApi error={reversar.error} mensaje={mensajeError(reversar.error, 'reversar')} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" disabled={reversar.isPending}>
          {reversar.isPending ? 'Reversando…' : 'Confirmar reverso'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={reversar.isPending}
          onClick={() => {
            setAbierto(false)
            setMotivo('')
            setError(undefined)
            reversar.reset()
          }}
        >
          Cancelar
        </Button>
      </div>
    </form>
  )
}
