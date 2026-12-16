import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'

import { Button, Input, Label } from '@/shared/ui'
import { toApiError } from '@/shared/api'
import { buscarCuentas } from '@/features/cuenta/api/cuentas.api'
import { solicitarPagoJudicial } from '@/features/cuenta/api/retenciones.api'
import { Aviso } from '@/features/cuenta/components/Aviso'
import { errorPagoJudicial, mensajeErrorPagoJudicial } from '@/features/cuenta/lib/pago-judicial'

interface Destino {
  idCuenta: number
  numeroCuenta: string
  nombreTitular?: string | null
}

interface Props {
  idCuenta: number
  idRetencion: number
  monto: string
  onAceptada: (idSolicitud: number) => void
  onCancelar: () => void
}

/** E7-16 · Primero se identifica la cuenta de destino para confirmar el titular; luego se envía a aprobación */
export function PagoJudicialRetencion({ idCuenta, idRetencion, monto, onAceptada, onCancelar }: Props) {
  const [numero, setNumero] = useState('')
  const [referencia, setReferencia] = useState('')
  const [invalido, setInvalido] = useState<string | null>(null)
  const [destino, setDestino] = useState<Destino | null>(null)

  const buscar = useMutation({
    mutationFn: async (numeroCuenta: string) => {
      const { items } = await buscarCuentas({ numeroCuenta, page: '1', pageSize: '5' })
      return items.find(cuenta => cuenta.numeroCuenta === numeroCuenta) ?? null
    },
    onSuccess: cuenta => {
      setDestino(cuenta)
      if (!cuenta) setInvalido('No encontramos una cuenta con ese número.')
    },
  })
  const enviar = useMutation({
    mutationFn: (cuenta: Destino) =>
      solicitarPagoJudicial(idCuenta, idRetencion, { idCuentaDestino: cuenta.idCuenta, referenciaJudicial: referencia.trim() }),
    onSuccess: ({ idSolicitud }) => onAceptada(idSolicitud),
  })

  function cambiarNumero(valor: string) {
    setNumero(valor)
    setDestino(null)
    buscar.reset()
    enviar.reset()
  }

  function solicitar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const problema = errorPagoJudicial(numero, referencia)
    setInvalido(problema)
    if (problema) return
    if (destino) enviar.mutate(destino)
    else buscar.mutate(numero.trim())
  }

  return (
    <form className="space-y-4" onSubmit={solicitar} noValidate>
      <h3 className="font-semibold">Pago por orden judicial</h3>
      <p className="text-sm text-muted-foreground">
        Se transfiere {monto} retenidos a la cuenta de destino cuando la solicitud se aprueba.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="pago-destino">Cuenta de destino</Label>
          <Input id="pago-destino" value={numero} maxLength={20} onChange={e => cambiarNumero(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="pago-referencia">Referencia de la orden judicial</Label>
          <Input id="pago-referencia" value={referencia} maxLength={60} onChange={e => { setReferencia(e.target.value); enviar.reset() }} />
        </div>
      </div>
      {destino && (
        <p role="status">Destino: {destino.numeroCuenta}{destino.nombreTitular ? ` · ${destino.nombreTitular}` : ''}</p>
      )}
      {invalido && <Aviso tono="error">{invalido}</Aviso>}
      {buscar.isError && <Aviso tono="error">{toApiError(buscar.error).message}</Aviso>}
      {enviar.isError && <Aviso tono="error">{mensajeErrorPagoJudicial(enviar.error)}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={buscar.isPending || enviar.isPending}>
          {destino ? 'Enviar a aprobación' : 'Verificar cuenta de destino'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  )
}
