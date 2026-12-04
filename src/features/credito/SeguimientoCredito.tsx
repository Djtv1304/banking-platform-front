import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

type Cuota = {
  idCuota: number; numero: number; vencimiento: string; capital: string; capitalAbonado: string
  interes: string; interesPagado: string; seguros: string; segurosPagados: string
  impuestos: string; impuestosPagados: string; estado: string
}
type Pago = { idTransaccion: number; fechaPago: string; monto: string; estado: string }
type Evento = { tipo: string; fechaUtc: string }
type Seguimiento = {
  idCredito: number; numeroCredito: string; idSolicitud: number; idCliente: number
  idAgencia: string; montoOriginal: string; capitalPendiente: string; tasaNominalAnual: string
  estado: string; estadoCartera: string; condicion: string; fechaDesembolso: string
  fechaCancelacion: string | null; cuotas: Cuota[]; pagos: Pago[]; historial: Evento[]
}
type Liquidacion = {
  idCredito: number; fechaCorte: string; capitalPendiente: string; principalVencido: string
  interesVencido: string; segurosVencidos: string; impuestosVencidos: string
  moraPendiente: string; totalExigibleVencido: string; incluyeInteresFuturo: boolean
}

export function SeguimientoCredito() {
  const [credito, setCredito] = useState('')
  const [consultado, setConsultado] = useState('')
  const [corte, setCorte] = useState(new Date().toISOString().slice(0, 10))
  const consultas = useQuery({
    queryKey: ['creditos', 'seguimiento', consultado, corte],
    enabled: /^[1-9][0-9]{0,18}$/.test(consultado) && /^\d{4}-\d{2}-\d{2}$/.test(corte),
    queryFn: async () => {
      const id = encodeURIComponent(consultado)
      const [seguimiento, liquidacion] = await Promise.all([
        apiClient.get<Seguimiento>(`/api/v1/creditos/${id}/seguimiento`),
        apiClient.get<Liquidacion>(`/api/v1/creditos/${id}/liquidacion`, { params: { fechaCorte: corte } }),
      ])
      return { seguimiento: seguimiento.data, liquidacion: liquidacion.data }
    },
  })

  return <section aria-labelledby="seguimiento-title" className="grid gap-4">
    <h2 id="seguimiento-title" className="text-xl font-semibold">Seguimiento y liquidación a una fecha</h2>
    <form className="grid max-w-xl gap-3 sm:grid-cols-3" onSubmit={event => {
      event.preventDefault()
      if (/^[1-9][0-9]{0,18}$/.test(credito)) setConsultado(credito)
    }}>
      <label htmlFor="seguimiento-credito-id">Identificador de crédito</label>
      <Input id="seguimiento-credito-id" value={credito} inputMode="numeric" onChange={event => setCredito(event.target.value)} required />
      <label htmlFor="seguimiento-fecha-corte">Fecha de corte</label>
      <Input id="seguimiento-fecha-corte" type="date" value={corte} onChange={event => setCorte(event.target.value)} required />
      <Button type="submit">Consultar</Button>
    </form>
    {consultas.isError && <p role="alert">{consultas.error.message}</p>}
    {consultas.data && <>
      <div className="rounded-lg border p-4">
        <h3 className="font-semibold">Crédito {consultas.data.seguimiento.numeroCredito}</h3>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <dt>Estado</dt><dd>{consultas.data.seguimiento.estado}</dd>
          <dt>Capital pendiente actual</dt><dd>USD {consultas.data.seguimiento.capitalPendiente}</dd>
          <dt>Condición</dt><dd>{consultas.data.seguimiento.condicion}</dd>
          <dt>Desembolso</dt><dd>{consultas.data.seguimiento.fechaDesembolso}</dd>
        </dl>
      </div>
      <div className="rounded-lg border p-4">
        <h3 className="font-semibold">Exigible vencido al {consultas.data.liquidacion.fechaCorte}</h3>
        <p>USD {consultas.data.liquidacion.totalExigibleVencido}</p>
        <p>Capital pendiente: USD {consultas.data.liquidacion.capitalPendiente}; principal vencido: USD {consultas.data.liquidacion.principalVencido}; interés vencido: USD {consultas.data.liquidacion.interesVencido}; seguros: USD {consultas.data.liquidacion.segurosVencidos}; impuestos: USD {consultas.data.liquidacion.impuestosVencidos}; mora: USD {consultas.data.liquidacion.moraPendiente}.</p>
        {!consultas.data.liquidacion.incluyeInteresFuturo && <p role="note">El total exigible vencido no incluye intereses futuros y no constituye una cotización de cancelación anticipada.</p>}
      </div>
      <div className="overflow-x-auto"><table>
        <caption className="text-left font-medium">Plan de cuotas y valores pagados</caption>
        <thead><tr><th scope="col">Cuota</th><th scope="col">Vence</th><th scope="col">Estado</th><th scope="col">Capital</th><th scope="col">Interés</th><th scope="col">Seguro</th><th scope="col">Impuestos</th></tr></thead>
        <tbody>{consultas.data.seguimiento.cuotas.map(c => <tr key={c.idCuota}>
          <th scope="row">{c.numero}</th><td>{c.vencimiento}</td><td>{c.estado}</td><td>{c.capital} / {c.capitalAbonado}</td><td>{c.interes} / {c.interesPagado}</td><td>{c.seguros} / {c.segurosPagados}</td><td>{c.impuestos} / {c.impuestosPagados}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="overflow-x-auto"><table>
        <caption className="text-left font-medium">Pagos y reversos</caption>
        <thead><tr><th scope="col">Transacción</th><th scope="col">Fecha</th><th scope="col">Monto</th><th scope="col">Estado</th></tr></thead>
        <tbody>{consultas.data.seguimiento.pagos.map(p => <tr key={p.idTransaccion}><th scope="row">{p.idTransaccion}</th><td>{p.fechaPago}</td><td>{p.monto}</td><td>{p.estado}</td></tr>)}</tbody>
      </table></div>
      <ul aria-label="Historial del crédito">{consultas.data.seguimiento.historial.map((e, i) => <li key={`${e.fechaUtc}-${i}`}>{e.fechaUtc}: {e.tipo}</li>)}</ul>
    </>}
  </section>
}
