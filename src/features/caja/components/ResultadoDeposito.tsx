import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { etiquetaValor } from '@/features/boveda'
import { mensajeErrorCaja, registrarSeriesDeposito } from '@/features/caja/api/caja.api'
import { BotonComprobante } from '@/features/caja/components/BotonComprobante'
import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import type { ComprobanteDeposito, DatosDeposito } from '@/features/caja/api/deposito.contract'
import { leerSeries, MAXIMO_SERIES } from '@/features/caja/lib/deposito'
import { formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'
import { useDenominaciones } from '@/features/catalogos'
import { Aviso, Button, Label, Textarea } from '@/shared/ui'

function RegistroSeries({
  idTransaccion, pieza, valor, alGuardar,
}: {
  idTransaccion: number
  pieza: PiezaDotacion
  valor: number | undefined
  alGuardar: (idDenominacion: number) => void
}) {
  const [texto, setTexto] = useState('')
  const [error, setError] = useState<string>()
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
      setError(`Ingresa ${pieza.cantidad} series distintas de hasta 20 letras o números cada una.`)
      return
    }
    setError(undefined)
    guardar.mutate(series)
  }

  if (pieza.cantidad > MAXIMO_SERIES) {
    return <Aviso tono="error">La denominación {etiqueta} requiere {pieza.cantidad} series. Caja admite hasta {MAXIMO_SERIES} por denominación.</Aviso>
  }
  if (guardar.isSuccess) return <p className="text-sm font-medium text-heading">{etiqueta} · Series registradas</p>

  return (
    <form className="grid gap-2" onSubmit={enviar}>
      <Label htmlFor={id}>{etiqueta} · {pieza.cantidad} {pieza.cantidad === 1 ? 'serie' : 'series'}</Label>
      <Textarea
        id={id}
        value={texto}
        onChange={(evento) => { setTexto(evento.target.value); setError(undefined) }}
        rows={Math.min(5, Math.max(2, pieza.cantidad))}
        aria-describedby={error ? `${id}-error` : 'deposito-series-ayuda'}
        aria-invalid={!!error}
        disabled={guardar.isPending}
        spellCheck={false}
      />
      {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
      {guardar.isError && (
        <Aviso tono="error">
          {mensajeErrorCaja(guardar.error, 'registrar las series', 'No pudimos confirmar las series. El depósito ya quedó registrado.')}
        </Aviso>
      )}
      <Button type="submit" variant="outline" className="w-fit" disabled={guardar.isPending}>
        {guardar.isPending ? 'Guardando…' : 'Guardar series'}
      </Button>
    </form>
  )
}

export function ResultadoDeposito({
  comprobante, numeroCuenta, datos, alNuevo,
}: {
  comprobante: ComprobanteDeposito
  numeroCuenta: string
  datos: DatosDeposito
  alNuevo: () => void
}) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])
  const { data: catalogo } = useDenominaciones()
  const [guardadas, setGuardadas] = useState<ReadonlySet<number>>(new Set())
  const requeridas = datos.desglose.filter(({ idDenominacion }) => comprobante.denominacionesConSerie?.includes(idDenominacion))
  const pendientes = requeridas.some(({ idDenominacion }) => !guardadas.has(idDenominacion))

  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="deposito-comprobante">
      <h2 ref={titulo} tabIndex={-1} id="deposito-comprobante" className="text-xl font-semibold text-heading">Depósito registrado</h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Número de comprobante</dt>
          <dd className="font-semibold text-heading">{comprobante.numeroComprobante}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Cuenta</dt>
          <dd className="font-semibold text-heading">{numeroCuenta}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Monto depositado</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(comprobante.monto ?? datos.monto)}</dd>
        </div>
        {comprobante.fechaHoraSistema && (
          <div>
            <dt className="text-sm text-muted-foreground">Fecha y hora</dt>
            <dd className="font-semibold text-heading">{formatearFechaHora(comprobante.fechaHoraSistema)}</dd>
          </div>
        )}
      </dl>
      {comprobante.excedenteLimiteEfectivo && (
        <Aviso>Devuelve {formatearMonto(comprobante.excedenteLimiteEfectivo)} de excedente a la bóveda.</Aviso>
      )}
      {requeridas.length > 0 && (
        <section className="grid gap-4 border-t border-border pt-5" aria-labelledby="deposito-series">
          <div className="grid gap-1">
            <h3 id="deposito-series" className="font-semibold text-heading">Series de billetes</h3>
            <p id="deposito-series-ayuda" className="text-sm text-muted-foreground">Separa las series con espacios o saltos de línea.</p>
          </div>
          {requeridas.map((pieza) => (
            <RegistroSeries
              key={pieza.idDenominacion}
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
        <Button onClick={alNuevo} disabled={pendientes}>Nuevo depósito</Button>
      </div>
    </section>
  )
}
