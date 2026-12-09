import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormularioDeposito } from '@/features/caja/components/FormularioDeposito'
import type { DatosDeposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { CAJA_KEY, useJornadaActual } from '@/features/caja/hooks/useCaja'
import { useCuenta } from '@/features/cuenta'
import { apiClient, toApiError } from '@/shared/api'
import { Button } from '@/shared/ui'

interface Revision {
  deposito: DatosDeposito
  previsto: PrevalidacionDeposito
  clave: string
}

interface ReciboEfectivo {
  idDepositoEfectivo: number
  idTransaccion: number
  numeroComprobante: string
  creditoCancelado: boolean
}

export function CancelacionEfectivo({ credito, cuenta, monto, cuota = false }: {
  credito: string; cuenta: string; monto: string; cuota?: boolean
}) {
  const [revision, setRevision] = useState<Revision>()
  const cache = useQueryClient()
  const jornada = useJornadaActual(true)
  const cuentaDestino = useCuenta(Number(cuenta))
  const cancelacion = useMutation({
    mutationFn: async ({ idJornada, datos }: { idJornada: number; datos: Revision }) => {
      const { deposito, clave } = datos
      const { data } = await apiClient.post<ReciboEfectivo>(
        cuota ? `/api/v1/caja/jornadas/${idJornada}/pagos-credito`
          : `/api/v1/creditos/${encodeURIComponent(credito)}/pagos/cancelacion/efectivo`,
        {
          ...(cuota ? { idCredito: credito } : { idJornada }),
          idCuentaOrigen: deposito.idCuenta, monto, desglose: deposito.desglose,
          depositante: deposito.depositante, declaracionOrigenFondos: deposito.declaracionOrigenFondos,
        },
        { headers: { 'Idempotency-Key': clave } },
      )
      return data
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CAJA_KEY })
      void cache.invalidateQueries({ queryKey: ['creditos'] })
      void cache.invalidateQueries({ queryKey: ['cuentas'] })
    },
  })

  if (cancelacion.data) return <div role="status">
    {cancelacion.data.creditoCancelado ? 'Crédito cancelado.' : 'Pago registrado.'}
    {' '}Comprobante {cancelacion.data.numeroComprobante}.
    Depósito {cancelacion.data.idDepositoEfectivo}. Pago {cancelacion.data.idTransaccion}.
  </div>
  if (jornada.isError || cuentaDestino.isError) return <p role="alert">No se pudo consultar la jornada o la cuenta.</p>
  if (jornada.isPending || cuentaDestino.isPending) return <p role="status">Consultando jornada y cuenta…</p>
  const cuentaVigente = cuentaDestino.data
  const idJornada = jornada.data?.idJornadaCaja
  if (!idJornada || !cuentaVigente) return <p role="alert">Se requiere una jornada abierta y una cuenta vigente.</p>
  const errorRevision = revision && (
    Math.round(revision.deposito.monto * 100) !== Math.round(Number(monto) * 100)
      ? cuota ? 'El efectivo debe coincidir con el monto del pago.' : 'El efectivo debe coincidir con la liquidación.'
      : revision.previsto.comision || revision.previsto.requiereAutorizacion
        ? 'El depósito requiere revisión por comisión o autorización monetaria.'
        : ''
  )
  if (!revision) return <FormularioDeposito idJornada={idJornada} cuenta={cuentaVigente} alRevisar={(deposito, previsto) => {
    setRevision({ deposito, previsto, clave: crypto.randomUUID().replaceAll('-', '').slice(0, 24) })
  }} />

  return <div className="grid gap-2">
    <p>Efectivo recibido USD {revision.deposito.monto}. {cuota ? 'Pago' : 'Liquidación'} USD {monto}.</p>
    {errorRevision && <p role="alert">{errorRevision}</p>}
    {cancelacion.isError && <p role="alert">{toApiError(cancelacion.error).message}</p>}
    <Button type="button" disabled={cancelacion.isPending || !!errorRevision}
      onClick={() => cancelacion.mutate({ idJornada, datos: revision })}>
      {cuota ? 'Confirmar pago de cuota en efectivo' : 'Confirmar cancelación en efectivo'}
    </Button>
    <Button type="button" disabled={cancelacion.isPending}
      onClick={() => { setRevision(undefined); cancelacion.reset() }}>Revisar efectivo</Button>
  </div>
}
