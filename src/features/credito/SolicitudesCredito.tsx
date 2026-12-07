import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useProductos } from '@/features/catalogos'
import { ConfirmacionCredito, PlanesCredito } from '@/features/credito/DecisionCredito'
import { GestionGarantes, OpcionesGarantes } from '@/features/credito/Garantes'
import { useGarantes } from '@/features/credito/garantes.api'
import { buscarCuentas } from '@/features/cuenta/api/cuentas.api'
import { apiClient } from '@/shared/api'
import { Badge, Button, Input } from '@/shared/ui'

type Solicitud = {
  idSolicitud: number
  numeroSolicitud: string
  estado: string
  cuotaReferencial: string
}

type Simulacion = {
  cuotaReferencial: number
  totalIntereses: number
  totalSeguros: number
  totalImpuestos: number
  condicionesSeguro?: {
    huella: string
    rubros: { id: number; nombre: string; tipoCalculo: string; valor: number }[]
  }
  plan: { numero: number; vencimiento: string; capital: number; interes: number; valor: number }[]
}

type Cambio = {
  fechaHora: string
  observacion: string
  estadoNuevo: string | null
  valores: { cuota?: `${number}`; capacidad?: `${number}`; porcentajeCuotaCapacidad?: `${number}` | null } | null
}
const base = '/api/v1/creditos/solicitudes'
const dinero = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

export function SolicitudesCredito({ idCliente }: { idCliente: number }) {
  const cache = useQueryClient()
  const clave = ['creditos', 'solicitudes', idCliente] as const
  const catalogo = useProductos('Credito', undefined, idCliente)
  const garantes = useGarantes()
  const subproductos = catalogo.data.flatMap(p => p.subproductos.map(s => ({ ...s, idTipoCredito: p.idTipoCredito })))
  const cuentas = useQuery({
    queryKey: ['creditos', 'cuentas-destino', idCliente],
    queryFn: () => buscarCuentas({ idCliente: String(idCliente), pageSize: '50' }),
    gcTime: 0,
  })
  const solicitudes = useQuery({
    queryKey: clave,
    queryFn: async () => (await apiClient.get<Solicitud[]>(base, { params: { idCliente } })).data,
    gcTime: 0,
  })
  const [seleccion, setSeleccion] = useState<number>()
  const [plan, setPlan] = useState<Simulacion>()
  const historial = useQuery({
    queryKey: [...clave, seleccion],
    queryFn: async () => (await apiClient.get<Cambio[]>(`${base}/${seleccion}/historial`)).data,
    enabled: seleccion !== undefined,
    gcTime: 0,
  })
  const operacion = useMutation({
    mutationFn: async ({ formulario, simular }: { formulario: FormData; simular: boolean }) => {
      const idSubProducto = Number(formulario.get('subproducto'))
      const producto = subproductos.find(s => s.idSubProducto === idSubProducto)
      const condiciones = {
        idSubProducto,
        monto: formulario.get('monto'),
        plazoMeses: Number(formulario.get('plazo')),
        sistemaAmortizacion: formulario.get('sistema'),
      }
      if (simular) {
        if (!producto?.idTipoCredito) throw new Error('Selecciona un subproducto de crédito.')
        const { data } = await apiClient.post<Simulacion>('/api/v1/creditos/simulaciones', {
          ...condiciones, idTipoCredito: producto.idTipoCredito,
        })
        setPlan(data)
        return
      }
      const { data } = await apiClient.post<Solicitud>(base, {
        ...condiciones, idCliente,
        idCuentaDestino: Number(formulario.get('cuenta')),
        idGarante: Number(formulario.get('garante')) || null,
        proposito: formulario.get('proposito'),
        consienteConsultaBuro: formulario.has('consentimiento'),
        declaraLicitudFondos: formulario.has('licitud'),
        ...(plan?.condicionesSeguro && formulario.has('consentimientoSeguro')
          ? { consentimientoSeguro: plan.condicionesSeguro.huella }
          : {}),
      })
      setSeleccion(data.idSolicitud)
      await cache.invalidateQueries({ queryKey: clave })
    },
  })
  const desistir = useMutation({
    mutationFn: (motivo: FormDataEntryValue | null) =>
      apiClient.post(`${base}/${seleccion}/desistimiento`, { motivo }),
    onSuccess: () => cache.invalidateQueries({ queryKey: clave }),
  })
  const vincular = useMutation({
    mutationFn: (idGarante: number) => apiClient.post(`${base}/${seleccion}/garantes`, { idGarante }),
  })
  const seleccionada = solicitudes.data?.find(s => s.idSolicitud === seleccion)
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const accion = (evento.nativeEvent as SubmitEvent).submitter
    operacion.mutate({ formulario: new FormData(evento.currentTarget), simular: accion?.getAttribute('value') === 'simular' })
  }

  return (
    <div className="grid gap-6">
      <GestionGarantes idCliente={idCliente} />
      <form className="grid gap-3" onSubmit={enviar} onChange={evento => {
        const campo = evento.target
        if ((campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement)
          && ["subproducto", "monto", "plazo", "sistema"].includes(campo.name)) {
          setPlan(undefined)
          operacion.reset()
        }
      }}>
        <label>Subproducto <select className="w-full rounded-md border p-2" name="subproducto" required>
          <option value="">Selecciona un subproducto</option>
          {subproductos.map(s => <option key={s.idSubProducto} value={s.idSubProducto}>{s.nombreSubProducto}</option>)}
        </select></label>
        <label>Monto <Input name="monto" type="number" min="0.01" step="0.01" required /></label>
        <label>Plazo en meses <Input name="plazo" type="number" min="1" max="600" required /></label>
        <label>Sistema de amortización <select className="w-full rounded-md border p-2" name="sistema">
          <option value="FRANCES">Francés</option><option value="ALEMAN">Alemán</option>
        </select></label>
        <label>Cuenta destino <select className="w-full rounded-md border p-2" name="cuenta" required>
          <option value="">Selecciona una cuenta de ahorro</option>
          {cuentas.data?.items.filter(c => c.tipoCuenta === 'Ahorro' && c.estado === 'ACTIVA').map(c =>
            <option key={c.idCuenta} value={c.idCuenta}>{c.numeroCuenta}</option>,
          )}
        </select></label>
        <label>Propósito <Input name="proposito" maxLength={150} required /></label>
        <label>Garante, si corresponde <select name="garante" className="w-full rounded-md border p-2">
          <OpcionesGarantes garantes={garantes.data ?? []} />
        </select></label>
        {garantes.error && <p role="alert">{garantes.error.message}</p>}
        <label><input type="checkbox" name="consentimiento" required /> Confirmo el consentimiento para consultar el buró</label>
        <label><input type="checkbox" name="licitud" required /> El titular declara la licitud de los fondos</label>
        {plan?.condicionesSeguro && <fieldset key={plan.condicionesSeguro.huella} className="grid gap-2">
          <legend>Condiciones del seguro de crédito</legend>
          <ul>{plan.condicionesSeguro.rubros.map(seguro => <li key={seguro.id}>
            {seguro.nombre} · {seguro.tipoCalculo === 'Porcentaje' ? `${seguro.valor} %` : dinero.format(seguro.valor)}
          </li>)}</ul>
          <label><input type="checkbox" name="consentimientoSeguro" required /> El titular acepta estas condiciones del seguro.</label>
        </fieldset>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" value="simular" formNoValidate variant="outline" disabled={operacion.isPending}>Simular</Button>
          <Button type="submit" disabled={operacion.isPending}>Registrar y evaluar</Button>
        </div>
        {operacion.error && <p role="alert">{operacion.error.message}</p>}
      </form>
      {plan && <div className="overflow-x-auto">
        <p>Cuota {dinero.format(plan.cuotaReferencial)} · Intereses {dinero.format(plan.totalIntereses)} · Seguros {dinero.format(plan.totalSeguros)} · Impuestos {dinero.format(plan.totalImpuestos)}</p>
        <table className="w-full text-left text-sm">
          <caption>Plan de amortización simulado</caption>
          <thead><tr><th>Cuota</th><th>Vencimiento</th><th>Capital</th><th>Interés</th><th>Total</th></tr></thead>
          <tbody>{plan.plan.map(c => <tr key={c.numero}><td>{c.numero}</td><td>{c.vencimiento}</td><td>{dinero.format(c.capital)}</td><td>{dinero.format(c.interes)}</td><td>{dinero.format(c.valor)}</td></tr>)}</tbody>
        </table>
      </div>}
      <section className="grid gap-3">
        <h3 className="font-semibold">Solicitudes del cliente</h3>
        {solicitudes.error && <p role="alert">{solicitudes.error.message}</p>}
        {solicitudes.data?.length === 0 && <p>El cliente aún no tiene solicitudes visibles.</p>}
        {solicitudes.data?.map(s => <Button key={s.idSolicitud} variant="outline" onClick={() => setSeleccion(s.idSolicitud)}>
          {s.numeroSolicitud} <Badge variant="secondary">{s.estado}</Badge>
        </Button>)}
        {seleccionada && <>
          {seleccionada.estado === 'REVISION_MANUAL' &&
            <ConfirmacionCredito key={seleccionada.idSolicitud} id={seleccionada.idSolicitud}
              alConfirmar={() => { void cache.invalidateQueries({ queryKey: clave }) }} />}
          {seleccionada.estado === 'APROBADA' && <PlanesCredito id={seleccionada.idSolicitud} />}
          {['REGISTRADA', 'REVISION_MANUAL', 'APROBADA'].includes(seleccionada.estado) &&
            <form className="flex flex-wrap items-end gap-2" onSubmit={e => {
              e.preventDefault()
              vincular.mutate(Number(new FormData(e.currentTarget).get('garante')))
            }}>
              <label>Vincular garante <select name="garante" required className="block rounded-md border p-2">
                <OpcionesGarantes garantes={garantes.data ?? []} />
              </select></label>
              <Button type="submit" disabled={vincular.isPending}>Vincular</Button>
              {vincular.error && <p role="alert">{vincular.error.message}</p>}
              {vincular.isSuccess && <p role="status">Garante vinculado.</p>}
            </form>}
          <h4 className="font-semibold">Historial de {seleccionada.numeroSolicitud}</h4>
          {historial.error && <p role="alert">{historial.error.message}</p>}
          <ul className="list-inside list-disc">{historial.data?.map((c, i) => <li key={`${c.fechaHora}-${i}`}>
            {c.observacion}
            {c.valores?.cuota && c.valores.capacidad && <p className="text-sm text-muted-foreground">
              Cuota {dinero.format(c.valores.cuota)} · Capacidad {dinero.format(c.valores.capacidad)}
              {c.valores.porcentajeCuotaCapacidad != null && ` · ${Number(c.valores.porcentajeCuotaCapacidad).toFixed(2)} %`}
            </p>}
          </li>)}</ul>
          {['REGISTRADA', 'REVISION_MANUAL', 'APROBADA'].includes(seleccionada.estado) &&
            <form onSubmit={e => { e.preventDefault(); desistir.mutate(new FormData(e.currentTarget).get('motivo')) }}>
              <label>Motivo del desistimiento <Input name="motivo" maxLength={150} required /></label>
              <Button className="mt-2" variant="outline" type="submit" disabled={desistir.isPending}>Desistir</Button>
              {desistir.error && <p role="alert">{desistir.error.message}</p>}
            </form>}
        </>}
      </section>
    </div>
  )
}
