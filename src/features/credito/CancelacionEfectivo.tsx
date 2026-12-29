import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { operacionSinConfirmar } from '@/features/caja/api/caja.api'
import { FormularioDeposito } from '@/features/caja/components/FormularioDeposito'
import type { DatosDeposito, PrevalidacionDeposito, SeriesDeposito } from '@/features/caja/api/deposito.contract'
import { CAJA_KEY, useJornadaActual } from '@/features/caja/hooks/useCaja'
import {
  AvisoExcedente, excedenteLimiteEfectivoSchema, mensajeErrorSeries, revisarSeries, SeccionSeries, seriesRechazadas,
} from '@/features/caja'
import { useCuenta } from '@/features/cuenta'
import { errorCredito } from '@/features/credito/presentacion'
import { apiClient } from '@/shared/api'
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
  /** El cobro dejó la ventanilla sobre su límite de efectivo (CAJ-10, P1) */
  excedenteLimiteEfectivo?: number | null
}

export function CancelacionEfectivo({
  credito, cuenta, monto, cuota = false, alBloquearOperacion, alDescargarCertificado, descargandoCertificado,
}: {
  credito: string; cuenta: string; monto: string; cuota?: boolean
  alBloquearOperacion: (bloqueada: boolean) => void
  alDescargarCertificado: () => void
  descargandoCertificado: boolean
}) {
  const t = useTranslate()
  const language = useLanguage()
  const localize = useTranslateKnown()
  const [revision, setRevision] = useState<Revision>()
  const [seriesPorDenominacion, setSeriesPorDenominacion] = useState<Record<number, string>>({})
  const [envioIncierto, setEnvioIncierto] = useState(false)
  const cache = useQueryClient()
  const jornada = useJornadaActual(true)
  const cuentaDestino = useCuenta(Number(cuenta))
  const cancelacion = useMutation({
    mutationFn: async ({ idJornada, datos, piezas }: { idJornada: number; datos: Revision; piezas: SeriesDeposito[] }) => {
      const { deposito, clave } = datos
      const { data } = await apiClient.post<ReciboEfectivo>(
        cuota ? `/api/v1/caja/jornadas/${idJornada}/pagos-credito`
          : `/api/v1/creditos/${encodeURIComponent(credito)}/pagos/cancelacion/efectivo`,
        {
          ...(cuota ? { idCredito: credito } : { idJornada }),
          idCuentaOrigen: deposito.idCuenta, monto, desglose: deposito.desglose,
          depositante: deposito.depositante, declaracionOrigenFondos: deposito.declaracionOrigenFondos,
          ...(piezas.length > 0 && { piezas }),
        },
        { headers: { 'Idempotency-Key': clave } },
      )
      return data
    },
    onSuccess: () => {
      alBloquearOperacion(false)
      void cache.invalidateQueries({ queryKey: CAJA_KEY })
      void cache.invalidateQueries({ queryKey: ['creditos'] })
      void cache.invalidateQueries({ queryKey: ['cuentas'] })
    },
    onError: (error) => {
      if (operacionSinConfirmar(error)) setEnvioIncierto(true)
      else if (!envioIncierto) alBloquearOperacion(false)
    },
  })

  if (cancelacion.data) return <div className="grid gap-2">
    <p role="status">
      {cancelacion.data.creditoCancelado ? t("Crédito cancelado.") : t("Pago registrado.")}
      {' '}{t("Comprobante")} {cancelacion.data.numeroComprobante}.
      {t("Depósito")} {cancelacion.data.idDepositoEfectivo}. {t("Pago")} {cancelacion.data.idTransaccion}.
    </p>
    <AvisoExcedente monto={excedenteLimiteEfectivoSchema.catch(null).parse(cancelacion.data.excedenteLimiteEfectivo)} />
    {cancelacion.data.creditoCancelado && <Button type="button" className="w-fit"
      disabled={descargandoCertificado} onClick={alDescargarCertificado}>
      {t("Descargar certificado de cancelación")}
    </Button>}
  </div>
  if (jornada.isError || cuentaDestino.isError) return <p role="alert">{t("No se pudo consultar la jornada o la cuenta.")}</p>
  if (jornada.isPending || cuentaDestino.isPending) return <p role="status">{t("Consultando jornada y cuenta…")}</p>
  const cuentaVigente = cuentaDestino.data
  const idJornada = jornada.data?.idJornadaCaja
  if (!idJornada || !cuentaVigente) return <p role="alert">{t("Se requiere una jornada abierta y una cuenta vigente.")}</p>
  const errorRevision = revision && (
    Math.round(revision.deposito.monto * 100) !== Math.round(Number(monto) * 100)
      ? cuota ? 'El efectivo debe coincidir con el monto del pago.' : 'El efectivo debe coincidir con la liquidación.'
      : revision.previsto.comision || revision.previsto.requiereAutorizacion
        ? 'El depósito requiere revisión por comisión o autorización monetaria.'
        : ''
  )
  if (!revision) return <FormularioDeposito idJornada={idJornada} cuenta={cuentaVigente} alRevisar={(deposito, previsto) => {
    setSeriesPorDenominacion({})
    setRevision({ deposito, previsto, clave: crypto.randomUUID().replaceAll('-', '').slice(0, 24) })
  }} />

  const series = revisarSeries(revision.deposito.desglose, revision.previsto.denominacionesConSerie, seriesPorDenominacion)
  const { piezas } = series
  const bloqueado = cancelacion.isPending || envioIncierto

  return <div className="grid gap-2">
    <p>{t("Efectivo recibido USD")} {revision.deposito.monto}. {cuota ? t("Pago") : t("Liquidación")} USD {monto}.</p>
    {errorRevision && <p role="alert">{localize(errorRevision)}</p>}
    {!errorRevision && <SeccionSeries
      id="pago-efectivo-series"
      revision={series}
      deshabilitado={bloqueado}
      marcadas={seriesRechazadas(cancelacion.error, cancelacion.variables?.piezas)}
      alCambiar={(idDenominacion, texto) => setSeriesPorDenominacion((actuales) => ({ ...actuales, [idDenominacion]: texto }))}
    />}
    {cancelacion.isError && <p role="alert">{envioIncierto
      ? t("No pudimos confirmar el resultado. Reintenta el mismo envío para recuperar el comprobante.")
      : mensajeErrorSeries(cancelacion.error, cancelacion.variables?.piezas, 'Pulsa «Revisar efectivo» para revisarla de nuevo.', language)
        ?? errorCredito(t, cancelacion.error)}</p>}
    <Button type="button" disabled={cancelacion.isPending || !!errorRevision || !series.completas || series.repetidas}
      onClick={() => {
        alBloquearOperacion(true)
        cancelacion.mutate({ idJornada, datos: revision, piezas })
      }}>
      {cuota ? t("Confirmar pago de cuota en efectivo") : t("Confirmar cancelación en efectivo")}
    </Button>
    <Button type="button" disabled={bloqueado}
      onClick={() => { setRevision(undefined); cancelacion.reset() }}>{t("Revisar efectivo")}</Button>
  </div>
}
