import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useProductos } from '@/features/catalogos'
import { condiciones, simularCredito, type CondicionesSimulacion, type Simulacion } from '@/features/credito/simulacion'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'

type Subproducto = { idSubProducto: number; nombreSubProducto: string; idTipoCredito?: number | null }

export function CamposSimulacion({ subproductos, inicial }: {
  subproductos: readonly Subproducto[]; inicial?: CondicionesSimulacion
}) {
  const subproductoInicial = subproductos.some(s => s.idSubProducto === inicial?.idSubProducto)
    ? inicial?.idSubProducto : ''
  return <>
    <label>Subproducto <select key={subproductoInicial} className="w-full rounded-md border border-input bg-background p-2" name="subproducto" required defaultValue={subproductoInicial}>
      <option value="">Selecciona un subproducto</option>
      {subproductos.map(s => <option key={s.idSubProducto} value={s.idSubProducto}>{s.nombreSubProducto}</option>)}
    </select></label>
    <label>Monto (USD) <Input name="monto" type="number" min="0.01" step="0.01" defaultValue={inicial?.monto} required /></label>
    <label>Plazo en meses <Input name="plazo" type="number" min="1" max="600" defaultValue={inicial?.plazoMeses} required /></label>
    <label>Sistema de amortización <select className="w-full rounded-md border border-input bg-background p-2" name="sistema" defaultValue={inicial?.sistemaAmortizacion ?? 'FRANCES'}>
      <option value="FRANCES">Francés</option><option value="ALEMAN">Alemán</option>
    </select></label>
  </>
}

const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
export function ResultadosSimulacion({ plan }: { plan: Simulacion }) {
  return <section className="grid gap-3" aria-label="Resultado de simulación">
    <dl className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div><dt>Primera cuota estimada</dt><dd className="font-semibold">{usd.format(plan.cuotaReferencial)}</dd></div>
      <div><dt>Intereses</dt><dd>{usd.format(plan.totalIntereses)}</dd></div>
      <div><dt>Seguros</dt><dd>{usd.format(plan.totalSeguros)}</dd></div>
      <div><dt>Impuestos</dt><dd>{usd.format(plan.totalImpuestos)}</dd></div>
      {plan.costoTotal !== undefined && <div><dt>Total estimado a pagar</dt><dd>{usd.format(plan.costoTotal)}</dd></div>}
      {plan.tasaNominalAnual !== undefined && <div><dt>Tasa nominal anual</dt><dd>{new Intl.NumberFormat('es-EC', { style: 'percent', maximumFractionDigits: 4 }).format(plan.tasaNominalAnual)}</dd></div>}
    </dl>
    <TablaCredito caption="Tabla de amortización" columns={['Cuota', 'Vencimiento', 'Capital', 'Interés', 'Total']}
      rows={plan.plan.map(c => ({ id: c.numero, header: c.numero, cells: [
        c.vencimiento, usd.format(c.capital), usd.format(c.interes), usd.format(c.valor),
      ] }))} />
  </section>
}

export function SimuladorCredito() {
  const catalogo = useProductos('Credito')
  const [errorEntrada, setErrorEntrada] = useState(false)
  const subproductos = catalogo.data.flatMap(p => p.subproductos.map(s => ({ ...s, idTipoCredito: p.idTipoCredito })))
  const simulacion = useMutation({
    mutationFn: async (datos: CondicionesSimulacion) => {
      const tipo = subproductos.find(s => s.idSubProducto === datos.idSubProducto)?.idTipoCredito
      if (!tipo) throw new Error('Selecciona un subproducto con condiciones de crédito disponibles.')
      const plan = await simularCredito({ ...datos, idTipoCredito: tipo })
      return { datos, plan }
    },
  })
  return <section className="mx-auto grid max-w-5xl gap-5" aria-labelledby="simulador-creditos">
    <header>
      <h1 id="simulador-creditos" className="text-3xl font-bold text-heading">Simulador de créditos</h1>
      <p className="mt-2 text-muted-foreground">Explora las cuotas estimadas. La simulación no aprueba ni desembolsa un crédito.</p>
    </header>
    {catalogo.isPending && <p role="status">Cargando subproductos…</p>}
    {catalogo.error && <p role="alert">No se pudieron cargar los subproductos de crédito.</p>}
    {!catalogo.isPending && !catalogo.error && subproductos.length === 0 && <p>No hay subproductos de crédito disponibles.</p>}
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
        <div className="sm:col-span-2"><Button type="submit">{simulacion.isPending ? 'Calculando…' : 'Simular'}</Button></div>
      </fieldset>
    </form>}
    {errorEntrada && <p role="alert">Revisa el monto y el plazo. Ingresa el importe con hasta dos decimales.</p>}
    {simulacion.isError && <p role="alert">{simulacion.error.message}</p>}
    {simulacion.data && <>
      <ResultadosSimulacion plan={simulacion.data.plan} />
      <Link className="w-fit rounded-md border px-4 py-2 text-link focus-visible:outline-2" to="/creditos/solicitudes"
        state={{ simulacion: simulacion.data.datos }}>Crear solicitud con esta simulación</Link>
    </>}
  </section>
}
