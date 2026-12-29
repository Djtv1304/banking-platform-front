import { ErrorInterfazCredito, errorCredito } from '@/features/credito/presentacion'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useProductos } from '@/features/catalogos'
import { condiciones, simularCredito, type CondicionesSimulacion, type Simulacion } from '@/features/credito/simulacion'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'
import { VencimientoCuota } from '@/features/credito/VencimientoCuota'

type Subproducto = { idSubProducto: number; nombreSubProducto: string; idTipoCredito?: number | null }

export function CamposSimulacion({ subproductos, inicial }: {
  subproductos: readonly Subproducto[]; inicial?: CondicionesSimulacion
}) {
  const t = useTranslate()
  const subproductoInicial = subproductos.some(s => s.idSubProducto === inicial?.idSubProducto)
    ? inicial?.idSubProducto : ''
  return <>
    <label>{t("Subproducto")} <select key={subproductoInicial} className="w-full rounded-md border border-input bg-background p-2" name="subproducto" required defaultValue={subproductoInicial}>
      <option value="">{t("Selecciona un subproducto")}</option>
      {subproductos.map(s => <option key={s.idSubProducto} value={s.idSubProducto}>{s.nombreSubProducto}</option>)}
    </select></label>
    <label>{t("Monto (USD)")} <Input name="monto" type="number" min="0.01" step="0.01" defaultValue={inicial?.monto} required /></label>
    <label>{t("Plazo en meses")} <Input name="plazo" type="number" min="1" max="600" defaultValue={inicial?.plazoMeses} required /></label>
    <label>{t("Sistema de amortización")} <select className="w-full rounded-md border border-input bg-background p-2" name="sistema" defaultValue={inicial?.sistemaAmortizacion ?? 'FRANCES'}>
      <option value="FRANCES">{t("Francés")}</option><option value="ALEMAN">{t("Alemán")}</option>
    </select></label>
  </>
}

export function ResultadosSimulacion({ plan }: { plan: Simulacion }) {
  const locale = LOCALES[useLanguage()]
  const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const t = useTranslate()
  return <section className="grid gap-3" aria-label={t("Resultado de simulación")}>
    <dl className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div><dt>{t("Primera cuota estimada")}</dt><dd className="font-semibold">{usd.format(plan.cuotaReferencial)}</dd></div>
      <div><dt>{t("Intereses")}</dt><dd>{usd.format(plan.totalIntereses)}</dd></div>
      <div><dt>{t("Seguros")}</dt><dd>{usd.format(plan.totalSeguros)}</dd></div>
      <div><dt>{t("Impuestos")}</dt><dd>{usd.format(plan.totalImpuestos)}</dd></div>
      {plan.costoTotal !== undefined && <div><dt>{t("Total estimado a pagar")}</dt><dd>{usd.format(plan.costoTotal)}</dd></div>}
      {plan.tasaNominalAnual !== undefined && <div><dt>{t("Tasa nominal anual")}</dt><dd>{new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 4 }).format(plan.tasaNominalAnual)}</dd></div>}
    </dl>
    <TablaCredito caption={t("Tabla de amortización")} columns={[t("Cuota"), t("Vencimiento"), t("Capital"), t("Interés"), t("Total")]}
      rows={plan.plan.map(c => ({ id: c.numero, header: c.numero, cells: [
        <VencimientoCuota {...c} />, usd.format(c.capital), usd.format(c.interes), usd.format(c.valor),
      ] }))} />
  </section>
}

export function SimuladorCredito() {
  const t = useTranslate()
  const catalogo = useProductos('Credito')
  const [errorEntrada, setErrorEntrada] = useState(false)
  const subproductos = catalogo.data.flatMap(p => p.subproductos.map(s => ({ ...s, idTipoCredito: p.idTipoCredito })))
  const simulacion = useMutation({
    mutationFn: async (datos: CondicionesSimulacion) => {
      const tipo = subproductos.find(s => s.idSubProducto === datos.idSubProducto)?.idTipoCredito
      if (!tipo) throw new ErrorInterfazCredito('Selecciona un subproducto con condiciones de crédito disponibles.')
      const plan = await simularCredito({ ...datos, idTipoCredito: tipo })
      return { datos, plan }
    },
  })
  return <section className="mx-auto grid max-w-5xl gap-5" aria-labelledby="simulador-creditos">
    <header>
      <h1 id="simulador-creditos" className="text-3xl font-bold text-heading">{t("Simulador de créditos")}</h1>
      <p className="mt-2 text-muted-foreground">{t("Explora las cuotas estimadas. La simulación no aprueba ni desembolsa un crédito.")}</p>
    </header>
    {catalogo.isPending && <p role="status">{t("Cargando subproductos…")}</p>}
    {catalogo.error && <p role="alert">{t("No se pudieron cargar los subproductos de crédito.")}</p>}
    {!catalogo.isPending && !catalogo.error && subproductos.length === 0 && <p>{t("No hay subproductos de crédito disponibles.")}</p>}
    {subproductos.length > 0 && <form className="grid max-w-2xl gap-3 sm:grid-cols-2" onSubmit={event => {
      event.preventDefault()
      if (simulacion.isPending) return
      const datos = new FormData(event.currentTarget)
      const entrada = condiciones.safeParse({
        idSubProducto: Number(datos.get('subproducto')), monto: datos.get('monto'),
        plazoMeses: Number(datos.get('plazo')), sistemaAmortizacion: datos.get('sistema'),
      })
      setErrorEntrada(!entrada.success)
      if (entrada.success) simulacion.mutate(entrada.data)
    }} onChange={() => { setErrorEntrada(false); if (!simulacion.isPending) simulacion.reset() }}>
      <fieldset disabled={simulacion.isPending} className="contents">
        <CamposSimulacion subproductos={subproductos} />
        <div className="sm:col-span-2"><Button type="submit">{simulacion.isPending ? t("Calculando…") : t("Simular")}</Button></div>
      </fieldset>
    </form>}
    {errorEntrada && <p role="alert">{t("Revisa el monto y el plazo. Ingresa el importe con hasta dos decimales.")}</p>}
    {simulacion.isError && <p role="alert">{errorCredito(t, simulacion.error)}</p>}
    {simulacion.data && <>
      <ResultadosSimulacion plan={simulacion.data.plan} />
      <Link className="w-fit rounded-md border px-4 py-2 text-link focus-visible:outline-2" to="/creditos/solicitudes"
        state={{ simulacion: simulacion.data.datos }}>{t("Crear solicitud con esta simulación")}</Link>
    </>}
  </section>
}
