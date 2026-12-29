import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { errorCredito } from '@/features/credito/presentacion'
import { apiClient, toApiError } from '@/shared/api'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'
import { VencimientoCuota, type FechasCuota } from '@/features/credito/VencimientoCuota'

type TipoRevision = 'Refinanciacion' | 'Reestructuracion'
type Condiciones = { tipo: TipoRevision; plazoMeses: number; capitalizarInteres: boolean }
type Decimal = string | number
type Cuota = { numero: number; capital: Decimal; interes: Decimal; valor: Decimal } & FechasCuota
type Plan = {
  tasaNominalAnual?: Decimal
  totalIntereses?: Decimal
  totalSeguros?: Decimal
  totalImpuestos?: Decimal
  costoTotal?: Decimal
  cuotaReferencial?: Decimal
  interesPrevioRevision?: Decimal | null
  plan: Cuota[]
}
type Cotizacion = {
  idSituacion: number
  saldoCapital: Decimal
  interesCapitalizado: Decimal
  plan: Plan
  planVigente?: Plan | null
  versionPlanVigente?: number
}
type Recepcion = {
  idRevision: number
  estado: 'PENDIENTE' | 'PENDIENTE_APLICACION' | 'RECHAZADA' | 'APLICADA' | 'VENCIDA'
  nivelRequerido: number
  aprobacionesRequeridas: number
}

function useFormatosCredito() {
  const locale = LOCALES[useLanguage()]
  const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const porcentaje = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 4 })
  return {
    moneda: (valor: Decimal | null | undefined) => valor == null ? '—' : usd.format(Number(valor)),
    tasa: (valor: Decimal | undefined) => valor == null ? '—' : porcentaje.format(Number(valor)),
  }
}

function DetalleCuotas({ titulo, plan }: { titulo: string; plan: Plan }) {
  const { moneda } = useFormatosCredito()
  const t = useTranslate()
  return <section className="min-w-0 rounded-lg border p-4" aria-label={titulo}>
    <TablaCredito caption={titulo} columns={[t("Cuota"), t("Vencimiento"), t("Capital"), t("Interés"), t("Importe")]} rows={plan.plan.map(c => ({
      id: c.numero, header: c.numero, cells: [<VencimientoCuota {...c} />, moneda(c.capital), moneda(c.interes), moneda(c.valor)],
    }))} />
  </section>
}

function Comparacion({ cotizacion }: { cotizacion: Cotizacion }) {
  const { moneda, tasa } = useFormatosCredito()
  const localize = useTranslateKnown()
  const t = useTranslate()
  const { plan, planVigente, versionPlanVigente, interesCapitalizado, saldoCapital } = cotizacion
  const tituloVigente = versionPlanVigente ? `${t("Plan vigente")} · ${t("versión")} ${versionPlanVigente}` : t("Plan vigente")
  const condiciones = [
    { nombre: 'Número de cuotas', vigente: planVigente?.plan.length ?? '—', propuesta: plan.plan.length },
    { nombre: 'Primera cuota del plan', vigente: moneda(planVigente?.cuotaReferencial), propuesta: moneda(plan.cuotaReferencial) },
    { nombre: 'Tasa nominal anual', vigente: tasa(planVigente?.tasaNominalAnual), propuesta: tasa(plan.tasaNominalAnual) },
    { nombre: 'Intereses del plan', vigente: moneda(planVigente?.totalIntereses), propuesta: moneda(plan.totalIntereses) },
    { nombre: 'Seguros', vigente: moneda(planVigente?.totalSeguros), propuesta: moneda(plan.totalSeguros) },
    { nombre: 'Impuestos', vigente: moneda(planVigente?.totalImpuestos), propuesta: moneda(plan.totalImpuestos) },
    { nombre: 'Total del plan', vigente: moneda(planVigente?.costoTotal), propuesta: moneda(plan.costoTotal) },
  ]
  if (Number(plan.interesPrevioRevision ?? 0) > 0 || Number(planVigente?.interesPrevioRevision ?? 0) > 0) {
    condiciones.splice(4, 0, {
      nombre: 'Interés previo conservado',
      vigente: moneda(planVigente?.interesPrevioRevision ?? 0),
      propuesta: moneda(plan.interesPrevioRevision ?? 0),
    })
  }
  return <div className="grid gap-4">
    <dl className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
      <div><dt>{t("Capital pendiente")}</dt><dd className="font-semibold tabular-nums">{moneda(saldoCapital)}</dd></div>
      {Number(interesCapitalizado) > 0 && <div>
        <dt>{t("Interés incorporado al capital en esta propuesta")}</dt>
        <dd className="font-semibold tabular-nums">{moneda(interesCapitalizado)}</dd>
      </div>}
    </dl>
    <TablaCredito caption={t("Comparación de condiciones")} columns={[t("Condición"), tituloVigente, t("Propuesta")]}
      rows={condiciones.map(fila => ({ id: fila.nombre, header: localize(fila.nombre), cells: [fila.vigente, fila.propuesta] }))} />
    {Number(plan.interesPrevioRevision ?? 0) > 0 && <p className="text-sm text-muted-foreground">
      {t("El interés previo se cobra con la primera cuota del plan propuesto y se mantiene separado del capital. Ese importe no genera nuevos intereses.")}
    </p>}
    <div className="grid gap-4 xl:grid-cols-2">
      {planVigente && <DetalleCuotas titulo={tituloVigente} plan={planVigente} />}
      <DetalleCuotas titulo={t("Plan propuesto")} plan={plan} />
    </div>
  </div>
}

function estadoSolicitud(respuesta: Recepcion, t: ReturnType<typeof useTranslate>) {
  switch (respuesta.estado) {
    case 'PENDIENTE':
      return t("Pendiente. Aprobaciones requeridas: {votos}. Nivel mínimo: {nivel}.", { votos: respuesta.aprobacionesRequeridas, nivel: respuesta.nivelRequerido })
    case 'PENDIENTE_APLICACION': return t("Aprobada. Está pendiente de aplicación.")
    case 'APLICADA': return t("Aplicada. El plan actualizado está disponible en el expediente del crédito.")
    case 'RECHAZADA': return t("La revisión fue rechazada.")
    case 'VENCIDA': return t("La fecha contable cambió. Cotiza y registra una nueva revisión.")
  }
}

export function RefinanciacionCredito() {
  const t = useTranslate()
  const [credito, setCredito] = useState('')
  const [tipo, setTipo] = useState<TipoRevision>('Refinanciacion')
  const [motivo, setMotivo] = useState('')
  const [confirma, confirmar] = useState(false)
  const solicitudEnCurso = useRef(false)
  const cotizar = useMutation({
    mutationFn: async (entrada: { credito: string; condiciones: Condiciones }) => {
      const url = `/api/v1/creditos/${encodeURIComponent(entrada.credito)}/refinanciaciones`
      const { data } = await apiClient.post<Cotizacion>(`${url}/cotizacion`, entrada.condiciones)
      return { datos: data, url, entrada, referencia: crypto.randomUUID() }
    },
  })
  const solicitar = useMutation({
    mutationFn: async ({ url, condiciones, referencia, motivo }: {
      url: string; condiciones: Condiciones; referencia: string; motivo: string
    }) => (await apiClient.post<Recepcion>(url, { ...condiciones, referencia, motivo })).data,
    onSettled: () => { solicitudEnCurso.current = false },
  })
  const cotizacion = cotizar.data
  const respuesta = solicitar.data
  const errorSolicitud = solicitar.isError ? toApiError(solicitar.error) : null
  const rechazoConfirmado = errorSolicitud && [400, 403, 404, 409, 422].includes(errorSolicitud.status ?? 0)
    && !errorSolicitud.code.startsWith('http_')
  const bloqueado = cotizar.isPending || solicitar.isPending || solicitar.isError || Boolean(respuesta)

  function limpiarRevision() {
    solicitar.reset()
    cotizar.reset()
    setMotivo('')
    confirmar(false)
  }

  return <section className="mx-auto grid max-w-6xl gap-5" aria-labelledby="refinanciacion-credito">
    <header>
      <h1 id="refinanciacion-credito" className="text-3xl font-bold text-heading">{t("Refinanciamiento y reestructuración")}</h1>
      <p className="mt-2 text-muted-foreground">{t("Para cotizar, debe existir una evaluación financiera nueva y vigente del cliente.")}</p>
    </header>
    <form className="grid max-w-2xl gap-3" onSubmit={evento => {
      evento.preventDefault()
      if (bloqueado) return
      const formulario = new FormData(evento.currentTarget)
      confirmar(false)
      cotizar.mutate({ credito, condiciones: { tipo, plazoMeses: Number(formulario.get('plazo')), capitalizarInteres: false } })
    }} onChange={() => {
      if (cotizar.data || cotizar.error) cotizar.reset()
      confirmar(false)
    }}>
      <fieldset disabled={bloqueado} className="grid gap-3">
        <label>{t("Número interno del crédito")}<Input value={credito} onChange={evento => setCredito(evento.target.value)}
          pattern="[1-9][0-9]{0,18}" inputMode="numeric" required /></label>
        <label>{t("Tipo de revisión")}<select value={tipo} onChange={evento => setTipo(evento.target.value === 'Reestructuracion' ? 'Reestructuracion' : 'Refinanciacion')}
          className="w-full rounded-md border border-input bg-background p-2">
          <option value="Refinanciacion">{t("Refinanciamiento · crédito al día")}</option>
          <option value="Reestructuracion">{t("Reestructuración · crédito vencido")}</option>
        </select></label>
        <label>{t("Nuevo plazo en meses")}<Input name="plazo" type="number" min={1} max={600} required /></label>
        {tipo === 'Reestructuracion' && <p className="text-sm text-muted-foreground">
          {t("Las condiciones vigentes mantienen los intereses vencidos separados del capital.")}
        </p>}
        <Button className="w-fit" type="submit">{cotizar.isPending ? t("Calculando…") : t("Calcular propuesta")}</Button>
      </fieldset>
    </form>
    {cotizar.isError && <p role="alert">{errorCredito(t, cotizar.error)}</p>}
    {cotizacion && <div className="grid gap-4">
      <Comparacion cotizacion={cotizacion.datos} />
      {respuesta ? <div className="grid gap-3">
        <p role="status">{t("Solicitud")} {respuesta.idRevision} {t("registrada.")} {estadoSolicitud(respuesta, t)}</p>
        <Button className="w-fit" variant="outline" onClick={limpiarRevision}>{t("Preparar otra solicitud")}</Button>
      </div>
        : <form className="grid max-w-2xl gap-3" onSubmit={evento => {
          evento.preventDefault()
          if (!confirma || solicitudEnCurso.current || rechazoConfirmado) return
          solicitudEnCurso.current = true
          solicitar.mutate({ url: cotizacion.url, condiciones: cotizacion.entrada.condiciones,
            referencia: cotizacion.referencia, motivo: motivo.trim() })
        }}>
          <label>{t("Motivo de la solicitud")}<Input required minLength={3} maxLength={300} value={motivo}
            disabled={solicitar.isPending || solicitar.isError} onChange={evento => setMotivo(evento.target.value)} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" required checked={confirma}
            disabled={solicitar.isPending || solicitar.isError} onChange={evento => confirmar(evento.target.checked)} /> {t("Confirmo que revisé el plan propuesto.")}</label>
          {errorSolicitud && <p role="alert">{errorCredito(t, errorSolicitud)}{!rechazoConfirmado &&
            " " + t("Vuelve a enviar con la misma referencia para recuperar el resultado sin duplicar la solicitud.")}</p>}
          {rechazoConfirmado ? <Button className="w-fit" variant="outline" type="button" onClick={limpiarRevision}>
            {t("Volver a calcular")}
          </Button> : <Button className="w-fit" type="submit" disabled={solicitar.isPending || !confirma || motivo.trim().length < 3}>
            {solicitar.isPending ? t("Enviando…") : solicitar.isError ? t("Reintentar la misma solicitud") : t("Enviar a aprobación")}
          </Button>}
        </form>}
    </div>}
  </section>
}
