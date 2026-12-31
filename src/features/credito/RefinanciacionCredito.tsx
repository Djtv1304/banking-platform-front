import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router'

import { CREDITOS_ROLES, hasAnyRole, useAuthStore } from '@/features/auth'
import { ENTRADA, ETIQUETA, LISTA, SECCION } from '@/features/credito/configuracion.campos'
import { ExigenciasAprobacion } from '@/features/credito/ExigenciasAprobacion'
import { useFechaCorta } from '@/features/credito/fechas'
import { DatoCredito } from '@/features/credito/FilaRevision'
import { errorCredito } from '@/features/credito/presentacion'
import { SeleccionCredito, type ClienteElegido } from '@/features/credito/SeleccionCredito'
import { TablaCredito } from '@/features/credito/TablaCredito'
import { VencimientoCuota, type FechasCuota } from '@/features/credito/VencimientoCuota'
import { apiClient, toApiError } from '@/shared/api'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Checkbox, Input, Textarea } from '@/shared/ui'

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
  const fecha = useFechaCorta()
  const t = useTranslate()
  return <section className="min-w-0" aria-label={titulo}>
    <TablaCredito acotada caption={titulo} columns={[t("Cuota"), t("Vencimiento"), t("Capital"), t("Interés"), t("Importe")]} rows={plan.plan.map(c => ({
      id: c.numero, header: c.numero, cells: [<VencimientoCuota vencimiento={fecha(c.vencimiento)} vencimientoOriginal={c.vencimientoOriginal && fecha(c.vencimientoOriginal)} />, moneda(c.capital), moneda(c.interes), moneda(c.valor)],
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
  return <div className="grid min-w-0 grid-cols-1 gap-4">
    <dl className="grid gap-3 sm:grid-cols-2">
      <DatoCredito titulo={t("Capital pendiente")}>{moneda(saldoCapital)}</DatoCredito>
      {Number(interesCapitalizado) > 0 && <DatoCredito titulo={t("Interés incorporado al capital en esta propuesta")}>{moneda(interesCapitalizado)}</DatoCredito>}
    </dl>
    <TablaCredito caption={t("Comparación de condiciones")} columns={[t("Condición"), tituloVigente, t("Propuesta")]}
      rows={condiciones.map(fila => ({ id: fila.nombre, header: localize(fila.nombre), cells: [fila.vigente, fila.propuesta] }))} />
    {Number(plan.interesPrevioRevision ?? 0) > 0 && <p className="text-sm text-muted-foreground">
      {t("El interés previo se cobra con la primera cuota del plan propuesto y se mantiene separado del capital. Ese importe no genera nuevos intereses.")}
    </p>}
    <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
      {planVigente && <DetalleCuotas titulo={tituloVigente} plan={planVigente} />}
      <DetalleCuotas titulo={t("Plan propuesto")} plan={plan} />
    </div>
  </div>
}

function estadoSolicitud(respuesta: Recepcion, t: ReturnType<typeof useTranslate>) {
  switch (respuesta.estado) {
    case 'PENDIENTE': return t("Queda pendiente de aprobación.")
    case 'PENDIENTE_APLICACION': return t("Aprobada. Está pendiente de aplicación.")
    case 'APLICADA': return t("Aplicada. El plan actualizado está disponible en el expediente del crédito.")
    case 'RECHAZADA': return t("La revisión fue rechazada.")
    case 'VENCIDA': return t("La fecha contable cambió. Cotiza y registra una nueva revisión.")
  }
}

function Requisitos({ tipo, cliente }: { tipo: TipoRevision; cliente?: number }) {
  const t = useTranslate()
  const requisitos = [
    t("El crédito está vigente o vencido, tiene capital pendiente y pertenece a tu agencia."),
    tipo === 'Refinanciacion' ? t("El crédito está al día, sin obligaciones vencidas.") : t("El crédito tiene obligaciones vencidas."),
    t("El cliente tiene una situación financiera vigente, con capacidad de pago y posterior a la usada en el crédito o en su última revisión."),
    t("La nueva cuota no supera la capacidad de pago evaluada."),
    t("No hay otra revisión pendiente ni se alcanzó el máximo de revisiones de la cooperativa."),
  ]
  return <section className={`${SECCION} content-start`} aria-labelledby="requisitos-revision">
    <h2 id="requisitos-revision" className="text-lg font-semibold text-heading">{t("Requisitos")}</h2>
    <p className="text-sm text-muted-foreground">{t("El sistema los comprueba al calcular la propuesta.")}</p>
    <ul className="grid gap-3 text-sm">{requisitos.map(texto => <li key={texto} className="flex items-start gap-2">
      <ClipboardCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-link" /><span>{texto}</span>
    </li>)}</ul>
    <Button asChild variant="outline" size="lg" className="h-auto min-h-9 w-fit px-4 py-2 whitespace-normal">
      <Link to={cliente ? `/clientes-busqueda/${cliente}#ficha-situacion-financiera` : '/clientes-busqueda'}>
        {cliente ? t("Ver situación financiera del cliente") : t("Buscar la ficha del cliente")}
      </Link>
    </Button>
  </section>
}

export function RefinanciacionCredito() {
  const t = useTranslate()
  const consultaCartera = useAuthStore(s => hasAnyRole(s.user?.roles ?? [], CREDITOS_ROLES.seguimiento))
  const [cliente, setCliente] = useState<ClienteElegido>()
  const [credito, setCredito] = useState('')
  const [sinCredito, avisarSinCredito] = useState(false)
  const [tipo, setTipo] = useState<TipoRevision>('Refinanciacion')
  const [plazo, setPlazo] = useState('')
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
  /** Una propuesta calculada no corresponde a los datos nuevos */
  function cambiar(aplicar: () => void) {
    if (cotizar.data || cotizar.error) cotizar.reset()
    confirmar(false)
    avisarSinCredito(false)
    aplicar()
  }

  return <section className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5" aria-labelledby="refinanciacion-credito">
    <header>
      <h1 id="refinanciacion-credito" className="text-3xl font-bold text-heading">{t("Refinanciamiento y reestructuración")}</h1>
      <p className="mt-2 text-muted-foreground">{t("Elige el crédito, calcula las nuevas condiciones y envíalas a aprobación.")}</p>
    </header>
    <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form className="min-w-0" onSubmit={evento => {
        evento.preventDefault()
        if (bloqueado) return
        if (!credito) return avisarSinCredito(true)
        confirmar(false)
        cotizar.mutate({ credito, condiciones: { tipo, plazoMeses: Number(plazo), capitalizarInteres: false } })
      }}>
        <fieldset disabled={bloqueado} className="grid min-w-0 grid-cols-1 gap-5">
          <section className={SECCION} aria-labelledby="credito-revision">
            <h2 id="credito-revision" className="text-lg font-semibold text-heading">{t("Crédito")}</h2>
            {consultaCartera
              ? <SeleccionCredito cliente={cliente} credito={credito}
                elegirCliente={elegido => cambiar(() => { setCliente(elegido); setCredito('') })}
                elegirCredito={elegido => cambiar(() => setCredito(elegido))} />
              : <div className="grid gap-2">
                <label htmlFor="credito-interno" className={ETIQUETA}>{t("Número interno del crédito")}</label>
                <Input id="credito-interno" className={`${ENTRADA} max-w-xs`} value={credito} pattern="[1-9][0-9]{0,18}" inputMode="numeric"
                  autoComplete="off" required aria-describedby="credito-interno-ayuda" onChange={evento => cambiar(() => setCredito(evento.target.value))} />
                <p id="credito-interno-ayuda" className="text-sm text-muted-foreground">{t("Tu perfil no puede consultar los créditos del cliente. Pide este número a administración, contabilidad o auditoría: aparece en la ficha del cliente, en Créditos y garantías.")}</p>
              </div>}
            {sinCredito && <Aviso tono="error">{t("Elige un crédito para calcular la propuesta.")}</Aviso>}
          </section>
          <section className={SECCION} aria-labelledby="propuesta-revision">
            <h2 id="propuesta-revision" className="text-lg font-semibold text-heading">{t("Propuesta")}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={`grid content-start gap-2 ${ETIQUETA}`}>{t("Tipo de revisión")}
                <select value={tipo} className={LISTA} onChange={evento => {
                  const elegido = evento.target.value === 'Reestructuracion' ? 'Reestructuracion' : 'Refinanciacion'
                  cambiar(() => setTipo(elegido))
                }}>
                  <option value="Refinanciacion">{t("Refinanciamiento · crédito al día")}</option>
                  <option value="Reestructuracion">{t("Reestructuración · crédito vencido")}</option>
                </select>
              </label>
              <label className={`grid content-start gap-2 ${ETIQUETA}`}>{t("Nuevo plazo en meses")}
                <Input className={ENTRADA} type="number" min={1} max={600} required value={plazo} onChange={evento => cambiar(() => setPlazo(evento.target.value))} />
              </label>
            </div>
            <p className="text-sm text-muted-foreground">{t("El interés pendiente se mantiene separado y no se suma al capital.")}</p>
            <Button className="w-fit px-4" size="lg" type="submit">{cotizar.isPending ? t("Calculando…") : t("Calcular propuesta")}</Button>
            {cotizar.isError && <Aviso tono="error" error={cotizar.error}>{errorCredito(t, cotizar.error)}</Aviso>}
          </section>
        </fieldset>
      </form>
      <Requisitos tipo={tipo} cliente={cliente?.id} />
    </div>
    {cotizacion && <section className={SECCION} aria-labelledby="resultado-revision">
      <h2 id="resultado-revision" className="text-lg font-semibold text-heading">{t("Resultado de la propuesta")}</h2>
      <Comparacion cotizacion={cotizacion.datos} />
    </section>}
    <section className={SECCION} aria-labelledby="exigencias-revision">
      <h2 id="exigencias-revision" className="text-lg font-semibold text-heading">{t("Exigencias de aprobación")}</h2>
      {respuesta ? <>
        <p role="status" className="font-medium">{t("Solicitud")} {respuesta.idRevision} {t("registrada.")} {estadoSolicitud(respuesta, t)}</p>
        {respuesta.estado === 'PENDIENTE' && <>
          <ExigenciasAprobacion etiqueta={t("Aprobación requerida")} nivel={respuesta.nivelRequerido} firmas={respuesta.aprobacionesRequeridas} />
          <p className="text-sm text-muted-foreground">{t("El órgano, la ponderación y los motivos se muestran en Aprobaciones de crédito al registrar una decisión.")}</p>
        </>}
        <Button className="w-fit px-4" size="lg" variant="outline" onClick={limpiarRevision}>{t("Preparar otra solicitud")}</Button>
      </> : <>
        <p className="text-sm text-muted-foreground">{t("Al enviar la solicitud, el sistema determina el nivel y las firmas con los niveles de aprobación vigentes. La solicitud vence si cambia el día contable.")}</p>
        {cotizacion && <form className="grid max-w-2xl gap-4" onSubmit={evento => {
          evento.preventDefault()
          if (!confirma || solicitudEnCurso.current || rechazoConfirmado) return
          solicitudEnCurso.current = true
          solicitar.mutate({ url: cotizacion.url, condiciones: cotizacion.entrada.condiciones,
            referencia: cotizacion.referencia, motivo: motivo.trim() })
        }}>
          <label className={`grid gap-2 ${ETIQUETA}`}>{t("Motivo de la solicitud")}<Textarea required minLength={3} maxLength={300} value={motivo} className="rounded-xl border-border bg-field text-base font-normal md:text-base dark:bg-field"
            disabled={solicitar.isPending || solicitar.isError} onChange={evento => setMotivo(evento.target.value)} /></label>
          <label className="flex min-h-11 items-center gap-3"><Checkbox required checked={confirma}
            disabled={solicitar.isPending || solicitar.isError} onCheckedChange={valor => confirmar(valor === true)} /> {t("Confirmo que revisé el plan propuesto.")}</label>
          {errorSolicitud && <Aviso tono="error" error={errorSolicitud}>{errorCredito(t, errorSolicitud)}{!rechazoConfirmado &&
            " " + t("Vuelve a enviar con la misma referencia para recuperar el resultado sin duplicar la solicitud.")}</Aviso>}
          {rechazoConfirmado ? <Button className="w-fit px-4" size="lg" variant="outline" type="button" onClick={limpiarRevision}>
            {t("Volver a calcular")}
          </Button> : <Button className="w-fit px-4" size="lg" type="submit" disabled={solicitar.isPending || !confirma || motivo.trim().length < 3}>
            {solicitar.isPending ? t("Enviando…") : solicitar.isError ? t("Reintentar la misma solicitud") : t("Enviar a aprobación")}
          </Button>}
        </form>}
      </>}
    </section>
  </section>
}
