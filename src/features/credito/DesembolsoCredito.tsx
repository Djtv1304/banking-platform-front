import { useMutation } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

type Comprobante = {
  idCredito: number
  idTransaccion: number
  comprobante: string
  principal: string
  solca: string
  neto: string
}

export function DesembolsoCredito() {
  const desembolso = useMutation({
    mutationFn: async (solicitud: string) => (
      await apiClient.post<Comprobante>(`/api/v1/creditos/solicitudes/${solicitud}/desembolso`)
    ).data,
  })
  const reverso = useMutation({
    mutationFn: async (solicitud: string) => (
      await apiClient.post<{ idSolicitudAprobacion: number }>(
        `/api/v1/creditos/solicitudes/${solicitud}/desembolso/reverso`,
      )
    ).data,
  })
  const recibo = desembolso.data

  return <section className="grid gap-3">
    <h2 className="font-semibold">Desembolso de crédito</h2>
    <form className="grid gap-2" onSubmit={event => {
      event.preventDefault()
      const solicitud = new FormData(event.currentTarget).get('solicitud')
      if (typeof solicitud === 'string' && /^[1-9][0-9]{0,18}$/.test(solicitud)) {
        desembolso.mutate(solicitud)
      }
    }}>
      <label>Identificador de la solicitud
        <Input name="solicitud" inputMode="numeric" pattern="[1-9][0-9]{0,18}" required />
      </label>
      <label><input type="checkbox" required /> Confirmo el desembolso en la cuenta destino aprobada.</label>
      <Button type="submit" disabled={desembolso.isPending}>
        {desembolso.isPending ? 'Procesando…' : 'Desembolsar'}
      </Button>
    </form>
    {desembolso.isError && <p role="alert">{desembolso.error.message}</p>}
    {recibo && <div role="status" className="grid gap-2">
      <p>Desembolso confirmado</p>
      <dl className="grid grid-cols-2 gap-2">
        <dt>Comprobante</dt><dd>{recibo.comprobante}</dd>
        <dt>Crédito</dt><dd>{recibo.idCredito}</dd>
        <dt>Transacción</dt><dd>{recibo.idTransaccion}</dd>
        <dt>Principal</dt><dd>USD {recibo.principal}</dd>
        <dt>SOLCA retenido</dt><dd>USD {recibo.solca}</dd>
        <dt>Neto acreditado</dt><dd>USD {recibo.neto}</dd>
      </dl>
      {desembolso.variables && <form className="grid gap-2" onSubmit={event => {
        event.preventDefault()
        if (desembolso.variables) reverso.mutate(desembolso.variables)
      }}>
        <label><input type="checkbox" required /> Confirmo que solicito el reverso de este desembolso.</label>
        <Button type="submit" disabled={reverso.isPending || reverso.isSuccess}>Solicitar reverso</Button>
      </form>}
      {reverso.isError && <p role="alert">{reverso.error.message}</p>}
      {reverso.data && <p role="status">Solicitud de aprobación {reverso.data.idSolicitudAprobacion}</p>}
    </div>}
  </section>
}
