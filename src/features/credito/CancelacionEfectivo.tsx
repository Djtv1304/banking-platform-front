import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { operacionSinConfirmar } from '@/features/caja/api/caja.api'
import { CampoSeriesBilletes } from '@/features/caja/components/CampoSeriesBilletes'
import { FormularioDeposito } from '@/features/caja/components/FormularioDeposito'
import type { DatosDeposito, PrevalidacionDeposito, SeriesDeposito } from '@/features/caja/api/deposito.contract'
import { CAJA_KEY, useJornadaActual } from '@/features/caja/hooks/useCaja'
import { leerSeries, MAXIMO_SERIES } from '@/features/caja/lib/deposito'
import { useDenominaciones } from '@/features/catalogos'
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

export function CancelacionEfectivo({
  credito, cuenta, monto, cuota = false, alBloquearOperacion, alDescargarCertificado, descargandoCertificado,
}: {
  credito: string; cuenta: string; monto: string; cuota?: boolean
  alBloquearOperacion: (bloqueada: boolean) => void
  alDescargarCertificado: () => void
  descargandoCertificado: boolean
}) {
  const [revision, setRevision] = useState<Revision>()
  const [seriesPorDenominacion, setSeriesPorDenominacion] = useState<Record<number, string>>({})
  const [envioIncierto, setEnvioIncierto] = useState(false)
  const cache = useQueryClient()
  const jornada = useJornadaActual(true)
  const cuentaDestino = useCuenta(Number(cuenta))
  const { data: catalogo } = useDenominaciones()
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
      {cancelacion.data.creditoCancelado ? 'Crédito cancelado.' : 'Pago registrado.'}
      {' '}Comprobante {cancelacion.data.numeroComprobante}.
      Depósito {cancelacion.data.idDepositoEfectivo}. Pago {cancelacion.data.idTransaccion}.
    </p>
    {cancelacion.data.creditoCancelado && <Button type="button" className="w-fit"
      disabled={descargandoCertificado} onClick={alDescargarCertificado}>
      Descargar certificado de cancelación
    </Button>}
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
    setSeriesPorDenominacion({})
    setRevision({ deposito, previsto, clave: crypto.randomUUID().replaceAll('-', '').slice(0, 24) })
  }} />

  const requeridas = revision.deposito.desglose
    .filter(({ idDenominacion }) => revision.previsto.denominacionesConSerie?.includes(idDenominacion))
    .map((pieza) => {
      const texto = seriesPorDenominacion[pieza.idDenominacion] ?? ''
      const series = pieza.cantidad <= MAXIMO_SERIES
        ? leerSeries(texto, pieza.cantidad)?.map(serie => serie.toUpperCase()) : undefined
      return { pieza, texto, series: series && new Set(series).size === pieza.cantidad ? series : null }
    })
  const piezas = requeridas.flatMap(({ pieza, series }) => series
    ? [{ idDenominacion: pieza.idDenominacion, cantidadDeclarada: pieza.cantidad, series }]
    : [])
  const faltanSeries = piezas.length !== requeridas.length
  const seriesRegistradas = piezas.flatMap(pieza => pieza.series)
  const seriesRepetidas = new Set(seriesRegistradas).size !== seriesRegistradas.length
  const bloqueado = cancelacion.isPending || envioIncierto

  return <div className="grid gap-2">
    <p>Efectivo recibido USD {revision.deposito.monto}. {cuota ? 'Pago' : 'Liquidación'} USD {monto}.</p>
    {errorRevision && <p role="alert">{errorRevision}</p>}
    {!errorRevision && requeridas.length > 0 && <fieldset className="grid gap-3 rounded-lg border p-4">
      <legend className="font-semibold">Series de billetes</legend>
      <p id="pago-efectivo-series-ayuda" className="text-sm text-muted-foreground">Separa las series con espacios o saltos de línea.</p>
      {requeridas.map(({ pieza, texto, series }) => <CampoSeriesBilletes
        key={pieza.idDenominacion}
        id={`pago-efectivo-series-${pieza.idDenominacion}`}
        pieza={pieza}
        valor={catalogo?.find(({ idDenominacion }) => idDenominacion === pieza.idDenominacion)?.valor}
        texto={texto}
        error={texto.trim().length > 0 && series === null}
        ayuda="pago-efectivo-series-ayuda"
        deshabilitado={bloqueado}
        alCambiar={(entrada) => setSeriesPorDenominacion((actuales) => ({ ...actuales, [pieza.idDenominacion]: entrada }))}
      />)}
      {seriesRepetidas && <p role="alert">Una misma serie no puede aparecer en distintas denominaciones.</p>}
    </fieldset>}
    {cancelacion.isError && <p role="alert">{envioIncierto
      ? 'No pudimos confirmar el resultado. Reintenta el mismo envío para recuperar el comprobante.'
      : toApiError(cancelacion.error).message}</p>}
    <Button type="button" disabled={cancelacion.isPending || !!errorRevision || faltanSeries || seriesRepetidas}
      onClick={() => {
        alBloquearOperacion(true)
        cancelacion.mutate({ idJornada, datos: revision, piezas })
      }}>
      {cuota ? 'Confirmar pago de cuota en efectivo' : 'Confirmar cancelación en efectivo'}
    </Button>
    <Button type="button" disabled={bloqueado}
      onClick={() => { setRevision(undefined); cancelacion.reset() }}>Revisar efectivo</Button>
  </div>
}
