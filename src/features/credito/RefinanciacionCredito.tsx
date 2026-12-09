import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiClient, toApiError } from '@/shared/api'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'

type TipoRevision = 'Refinanciacion' | 'Reestructuracion'
type Condiciones = { tipo: TipoRevision; plazoMeses: number; capitalizarInteres: boolean }
type Cuota = { numero: number; vencimiento: string; capital: string; interes: string; valor: string }
type Plan = { tasaNominalAnual?: string; totalIntereses?: string; cuotaReferencial?: string; plan: Cuota[] }
type Cotizacion = {
  idSituacion: number
  saldoCapital: string
  interesCapitalizado: string
  plan: Plan
  planVigente?: Plan | null
  versionPlanVigente?: number
}
type Recepcion = { idRevision: number; estado: string; nivelRequerido: number; aprobacionesRequeridas: number }
const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const moneda = (valor: string) => usd.format(Number(valor))

function ComparacionPlan({ titulo, plan }: { titulo: string; plan: Plan }) {
  return <section className="grid min-w-0 gap-3 rounded-lg border p-4" aria-label={titulo}>
    <h2 className="font-semibold">{titulo}</h2>
    <dl className="grid gap-2 sm:grid-cols-2">
      <div><dt>Cuotas</dt><dd>{plan.plan.length}</dd></div>
      {plan.cuotaReferencial && <div><dt>Primera cuota</dt><dd>{moneda(plan.cuotaReferencial)}</dd></div>}
      {plan.totalIntereses && <div><dt>Intereses</dt><dd>{moneda(plan.totalIntereses)}</dd></div>}
      {plan.tasaNominalAnual && <div><dt>Tasa nominal anual</dt><dd>
        {new Intl.NumberFormat('es-EC', { style: 'percent', maximumFractionDigits: 4 }).format(Number(plan.tasaNominalAnual))}
      </dd></div>}
    </dl>
    <TablaCredito caption={titulo} columns={['Cuota', 'Vencimiento', 'Capital', 'Interés', 'Importe']} rows={plan.plan.map(c => ({
      id: c.numero, header: c.numero, cells: [c.vencimiento, moneda(c.capital), moneda(c.interes), moneda(c.valor)],
    }))} />
  </section>
}

export function RefinanciacionCredito() {
  const [credito, setCredito] = useState('')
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
  const bloqueado = cotizar.isPending || solicitar.isPending || solicitar.isError || Boolean(respuesta)

  return <section className="mx-auto grid max-w-6xl gap-5" aria-labelledby="refinanciacion-credito">
    <header>
      <h1 id="refinanciacion-credito" className="text-3xl font-bold text-heading">Refinanciamiento y reestructuración</h1>
      <p className="mt-2 text-muted-foreground">Revisa las condiciones propuestas antes de solicitar una aprobación.</p>
    </header>
    <form className="grid max-w-2xl gap-3" onSubmit={evento => {
      evento.preventDefault()
      if (bloqueado) return
      const formulario = new FormData(evento.currentTarget)
      const tipo = formulario.get('tipo') === 'Reestructuracion' ? 'Reestructuracion' : 'Refinanciacion'
      confirmar(false)
      cotizar.mutate({ credito, condiciones: {
        tipo, plazoMeses: Number(formulario.get('plazo')), capitalizarInteres: formulario.has('capitalizar'),
      } })
    }} onChange={() => {
      if (cotizar.data || cotizar.error) cotizar.reset()
      confirmar(false)
    }}>
      <fieldset disabled={bloqueado} className="grid gap-3">
        <label>Número interno del crédito<Input value={credito} onChange={evento => setCredito(evento.target.value)}
          pattern="[1-9][0-9]{0,18}" inputMode="numeric" required /></label>
        <label>Tipo de revisión<select name="tipo" className="w-full rounded-md border border-input bg-background p-2">
          <option value="Refinanciacion">Refinanciamiento · crédito al día</option>
          <option value="Reestructuracion">Reestructuración · crédito vencido</option>
        </select></label>
        <label>Nuevo plazo en meses<Input name="plazo" type="number" min={1} max={600} required /></label>
        <label className="flex items-center gap-2"><input name="capitalizar" type="checkbox" /> Incorporar el interés vencido al capital</label>
        <Button className="w-fit" type="submit">{cotizar.isPending ? 'Calculando…' : 'Calcular propuesta'}</Button>
      </fieldset>
    </form>
    {cotizar.isError && <p role="alert">{toApiError(cotizar.error).message}</p>}
    {cotizacion && <div className="grid gap-4">
      <p>Capital pendiente <strong>{moneda(cotizacion.datos.saldoCapital)}</strong> · Interés capitalizado <strong>{moneda(cotizacion.datos.interesCapitalizado)}</strong></p>
      <div className="grid gap-4 xl:grid-cols-2">
        {cotizacion.datos.planVigente && <ComparacionPlan titulo={`Plan vigente${cotizacion.datos.versionPlanVigente ? ` · versión ${cotizacion.datos.versionPlanVigente}` : ''}`} plan={cotizacion.datos.planVigente} />}
        <ComparacionPlan titulo="Plan propuesto" plan={cotizacion.datos.plan} />
      </div>
      {respuesta ? <p role="status">Solicitud {respuesta.idRevision} registrada. Requiere {respuesta.aprobacionesRequeridas} aprobación(es) de nivel {respuesta.nivelRequerido}.</p>
        : <form className="grid max-w-2xl gap-3" onSubmit={evento => {
          evento.preventDefault()
          if (!confirma || solicitudEnCurso.current) return
          solicitudEnCurso.current = true
          solicitar.mutate({ url: cotizacion.url, condiciones: cotizacion.entrada.condiciones,
            referencia: cotizacion.referencia, motivo: motivo.trim() })
        }}>
          <label>Motivo de la solicitud<Input required minLength={3} maxLength={300} value={motivo}
            disabled={solicitar.isPending || solicitar.isError} onChange={evento => setMotivo(evento.target.value)} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" required checked={confirma}
            onChange={evento => confirmar(evento.target.checked)} /> Confirmo que revisé el plan propuesto.</label>
          {solicitar.isError && <p role="alert">{toApiError(solicitar.error).message} Puedes volver a consultar el resultado con la misma referencia.</p>}
          <Button className="w-fit" type="submit" disabled={solicitar.isPending || !confirma || motivo.trim().length < 3}>
            {solicitar.isPending ? 'Enviando…' : solicitar.isError ? 'Reintentar la misma solicitud' : 'Enviar a aprobación'}
          </Button>
        </form>}
    </div>}
  </section>
}
