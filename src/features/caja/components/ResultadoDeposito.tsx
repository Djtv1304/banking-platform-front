import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { etiquetaValor } from '@/features/boveda'
import { mensajeErrorDeposito, registrarSeriesDeposito } from '@/features/caja/api/caja.api'
import { AvisoExcedente } from '@/features/caja/components/AvisoExcedente'
import { NombreTipoPropio } from '@/features/caja/components/SelectorTipoPropio'
import { BotonComprobante } from '@/features/caja/components/BotonComprobante'
import { CampoSeriesBilletes } from '@/features/caja/components/CampoSeriesBilletes'
import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import { MAXIMO_SERIES, type ComprobanteDeposito, type Deposito } from '@/features/caja/api/deposito.contract'
import { leerSeries, seriesPorRegistrar } from '@/features/caja/lib/deposito'
import { formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'
import { useDenominaciones } from '@/features/catalogos'
import { BotonCertificado } from '@/features/cuenta'
import { Aviso, Button } from '@/shared/ui'

function RegistroSeries({
  operacion, idTransaccion, pieza, valor, alGuardar,
}: {
  operacion: string
  idTransaccion: number
  pieza: PiezaDotacion
  valor: number | undefined
  alGuardar: (idDenominacion: number) => void
}) {
  const language = useLanguage()
  const t = useTranslate()
  const [texto, setTexto] = useState('')
  const [error, setError] = useState(false)
  const id = `series-deposito-${pieza.idDenominacion}`
  const etiqueta = valor === undefined ? `Denominación ${pieza.idDenominacion}` : etiquetaValor(valor)
  const guardar = useMutation({
    mutationFn: (series: string[]) => registrarSeriesDeposito(idTransaccion, {
      idDenominacion: pieza.idDenominacion,
      cantidadDeclarada: pieza.cantidad,
      series,
    }),
    onSuccess: () => alGuardar(pieza.idDenominacion),
  })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (guardar.isPending) return
    const series = leerSeries(texto, pieza.cantidad)
    if (!series) {
      setError(true)
      return
    }
    setError(false)
    guardar.mutate(series)
  }

  const superaLimite = pieza.cantidad > MAXIMO_SERIES
  if (guardar.isSuccess) return <p className="text-sm font-medium text-heading">{etiqueta} {t("· Series registradas")}</p>

  return (
    <form className="grid gap-2" onSubmit={enviar}>
      <CampoSeriesBilletes
        id={id}
        pieza={pieza}
        valor={valor}
        texto={texto}
        error={error}
        ayuda="deposito-series-ayuda"
        deshabilitado={guardar.isPending}
        alCambiar={(entrada) => { setTexto(entrada); setError(false) }}
      />
      {guardar.isError && (
        <Aviso tono="error">
          {mensajeErrorDeposito(guardar.error, 'registrar las series', `No pudimos confirmar las series. El ${operacion} ya quedó registrado.`, undefined, language)}
        </Aviso>
      )}
      {!superaLimite && <Button type="submit" variant="outline" className="w-fit" disabled={guardar.isPending}>
        {guardar.isPending ? t("Guardando…") : t("Guardar series")}
      </Button>}
    </form>
  )
}

export function ResultadoDeposito({
  comprobante, numeroCuenta, idCuenta, datos, aporte = false, alNuevo,
}: {
  comprobante: ComprobanteDeposito
  numeroCuenta: string
  idCuenta: number
  datos: Deposito
  /** Aporte a certificados (E7-10) */
  aporte?: boolean
  alNuevo: () => void
}) {
  const language = useLanguage()
  const t = useTranslate()
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])
  const operacion = aporte ? 'aporte' : 'depósito'
  const { data: catalogo } = useDenominaciones()
  const [guardadas, setGuardadas] = useState<ReadonlySet<number>>(new Set())
  const requeridas = seriesPorRegistrar(comprobante, datos)
  const pendientes = requeridas.some(({ idDenominacion }) => !guardadas.has(idDenominacion))

  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="deposito-comprobante">
      <h2 ref={titulo} tabIndex={-1} id="deposito-comprobante" className="text-xl font-semibold text-heading">{aporte ? t("Aporte registrado") : t("Depósito registrado")}</h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <NombreTipoPropio nombre={comprobante.nombreTipoPropio} />
        <div>
          <dt className="text-sm text-muted-foreground">{t("Número de comprobante")}</dt>
          <dd className="font-semibold text-heading">{comprobante.numeroComprobante}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t("Cuenta")}</dt>
          <dd className="font-semibold text-heading">{numeroCuenta}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{aporte ? t("Monto aportado") : t("Monto depositado")}</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(comprobante.monto ?? datos.monto, language)}</dd>
        </div>
        {comprobante.certificado && (
          <div>
            <dt className="text-sm text-muted-foreground">{t("Número de certificado")}</dt>
            <dd className="font-semibold text-heading">{comprobante.certificado.numero}</dd>
          </div>
        )}
        {comprobante.fechaHoraSistema && (
          <div>
            <dt className="text-sm text-muted-foreground">{t("Fecha y hora")}</dt>
            <dd className="font-semibold text-heading">{formatearFechaHora(comprobante.fechaHoraSistema, language)}</dd>
          </div>
        )}
      </dl>
      <AvisoExcedente monto={comprobante.excedenteLimiteEfectivo} />
      {!!comprobante.seriesRegistradas?.length && (
        <p className="text-sm text-muted-foreground">
          {t("Series registradas:")} {comprobante.seriesRegistradas.map(({ idDenominacion, cantidad }) => {
            const valor = catalogo?.find((denominacion) => denominacion.idDenominacion === idDenominacion)?.valor
            const etiqueta = valor === undefined ? `Denominación ${idDenominacion}` : etiquetaValor(valor)
            return `${etiqueta} · ${cantidad}`
          }).join(', ')}.
        </p>
      )}
      {requeridas.length > 0 && (
        <section className="grid gap-4 border-t border-border pt-5" aria-labelledby="deposito-series">
          <div className="grid gap-1">
            <h3 id="deposito-series" className="font-semibold text-heading">{t("Series de billetes")}</h3>
            <p id="deposito-series-ayuda" className="text-sm text-muted-foreground">{t("Separa las series con espacios o saltos de línea.")}</p>
          </div>
          {requeridas.map((pieza) => (
            <RegistroSeries
              key={pieza.idDenominacion}
              operacion={operacion}
              idTransaccion={comprobante.idTransaccion}
              pieza={pieza}
              valor={catalogo?.find(({ idDenominacion }) => idDenominacion === pieza.idDenominacion)?.valor}
              alGuardar={(id) => setGuardadas((anteriores) => new Set(anteriores).add(id))}
            />
          ))}
        </section>
      )}
      <div className="flex flex-wrap items-start justify-end gap-3">
        <BotonComprobante idTransaccion={comprobante.idTransaccion} />
        {comprobante.certificado && <BotonCertificado idCuenta={idCuenta} {...comprobante.certificado} />}
        <Button onClick={alNuevo} disabled={pendientes}>{t("Nuevo")} {operacion}</Button>
      </div>
    </section>
  )
}
