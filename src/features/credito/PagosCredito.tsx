import { useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'

type Aplicacion = {
  idCuota: number
  numeroCuota: number
  capital: string
  interes: string
  seguros: string
  impuestos: string
  mora: string
  total: string
}

type Pago = {
  idCredito: number
  idTransaccion: number
  numeroComprobante: string
  estado: string
  monto: string
  repetida: boolean
  aplicaciones: Aplicacion[]
  creditoCancelado: boolean
}

type EntradaPago = { credito: string; cuenta: string; monto: string; tipo?: 'Cancelacion' }
type VistaPago = { fechaContable: string; totalExigible: string; aplicaciones: Aplicacion[] }

type CotizacionCancelacion = {
  fechaCorte: string
  totalCancelacion: string
  capitalPendiente: string
  interesVencido: string
  interesOrdinarioNoVencido: string
  moraPendiente: string
  segurosVencidos: string
  impuestosVencidos: string
}

const claveIdempotencia = () => crypto.randomUUID().replaceAll('-', '').slice(0, 24)

function DistribucionPago({ aplicaciones }: { aplicaciones: Aplicacion[] }) {
  return <TablaCredito caption="Distribución del pago" columns={['Cuota', 'Mora', 'Interés', 'Seguro', 'Impuestos', 'Capital', 'Total']} rows={aplicaciones.map(fila => ({
    id: fila.idCuota,
    header: fila.numeroCuota,
    cells: [fila.mora, fila.interes, fila.seguros, fila.impuestos, fila.capital, fila.total],
  }))} />
}

export function PagosCredito() {
  const ultimaPeticion = useRef<{ firma: string; clave: string } | undefined>(undefined)
  const vista = useMutation({
    mutationFn: async (entrada: EntradaPago) => {
      const { data } = await apiClient.get<VistaPago>(
        `/api/v1/creditos/${entrada.credito}/pagos/previsualizacion`,
        { params: { idCuentaOrigen: entrada.cuenta, monto: entrada.monto } },
      )
      return { entrada, ...data }
    },
  })
  const cancelacion = useMutation({
    mutationFn: async ({ credito, cuenta }: Pick<EntradaPago, 'credito' | 'cuenta'>) => {
      const { data } = await apiClient.get<CotizacionCancelacion>(
        `/api/v1/creditos/${credito}/pagos/cancelacion/previsualizacion`,
        { params: { idCuentaOrigen: cuenta } },
      )
      return { ...data, credito, cuenta }
    },
  })
  const pago = useMutation({
    mutationFn: async (entrada: EntradaPago) => {
      const firma = `${entrada.credito}:${entrada.cuenta}:${entrada.monto}:${entrada.tipo ?? 'Cuota'}`
      const clave = ultimaPeticion.current?.firma === firma
        ? ultimaPeticion.current.clave
        : claveIdempotencia()
      ultimaPeticion.current = { firma, clave }
      const { data } = await apiClient.post<Pago>(
        `/api/v1/creditos/${encodeURIComponent(entrada.credito)}/pagos`,
        { idCuentaOrigen: Number(entrada.cuenta), monto: entrada.monto, ...(entrada.tipo && { tipo: entrada.tipo }) },
        { headers: { 'Idempotency-Key': clave } },
      )
      ultimaPeticion.current = undefined
      return data
    },
    onSuccess: () => { vista.reset(); cancelacion.reset() },
  })
  const certificado = useMutation({
    mutationFn: async (idCredito: string) => {
      const { data } = await apiClient.get<Blob>(
        `/api/v1/creditos/${idCredito}/certificado-cancelacion`,
        { responseType: 'blob' },
      )
      const url = URL.createObjectURL(data)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = `certificado-cancelacion-${idCredito}.pdf`
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    },
  })

  return <section aria-labelledby="pago-cuota-title" className="grid max-w-3xl gap-4">
    <h2 id="pago-cuota-title" className="text-xl font-semibold">Cobrar cuota de crédito</h2>
    <p>El cobro se debita de la cuenta del titular. Los pagos se aplican a las cuotas exigibles más antiguas.</p>
    <form className="grid gap-3" onChange={() => { vista.reset(); pago.reset(); certificado.reset(); cancelacion.reset() }} onSubmit={event => {
      event.preventDefault()
      const datos = new FormData(event.currentTarget)
      const credito = String(datos.get('credito') ?? '')
      const cuenta = String(datos.get('cuenta') ?? '')
      const solicitada = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'cancelacion'
      if (solicitada) {
        if (/^[1-9][0-9]{0,18}$/.test(credito) && /^[1-9][0-9]{0,9}$/.test(cuenta)) {
          pago.reset()
          vista.reset()
          cancelacion.mutate({ credito, cuenta })
        }
        return
      }
      cancelacion.reset()
      const monto = String(datos.get('monto') ?? '')
      if (/^[1-9][0-9]{0,18}$/.test(credito) && /^[1-9][0-9]{0,9}$/.test(cuenta) && /^\d{1,14}(\.\d{1,2})?$/.test(monto) && Number(monto) > 0) {
        pago.reset()
        vista.mutate({ credito, cuenta, monto })
      }
    }}>
      <label htmlFor="pago-credito-id">Identificador de crédito</label>
      <Input id="pago-credito-id" name="credito" inputMode="numeric" pattern="[1-9][0-9]{0,18}" disabled={vista.isPending || pago.isPending || cancelacion.isPending} required />
      <label htmlFor="pago-credito-cuenta">Cuenta de débito del titular</label>
      <Input id="pago-credito-cuenta" name="cuenta" inputMode="numeric" pattern="[1-9][0-9]{0,9}" disabled={vista.isPending || pago.isPending || cancelacion.isPending} required />
      <label htmlFor="pago-credito-monto">Monto USD</label>
      <Input id="pago-credito-monto" name="monto" inputMode="decimal" pattern="[0-9]{1,14}(\.[0-9]{1,2})?" disabled={vista.isPending || pago.isPending || cancelacion.isPending} required />
      <Button type="submit" disabled={vista.isPending || pago.isPending || cancelacion.isPending}>
        {vista.isPending ? 'Consultando…' : 'Previsualizar pago'}
      </Button>
      <Button type="submit" value="cancelacion" formNoValidate disabled={vista.isPending || pago.isPending || cancelacion.isPending}>
        {cancelacion.isPending ? 'Calculando?' : 'Consultar cancelaci?n anticipada'}
      </Button>
    </form>
    {cancelacion.isError && <p role="alert">{cancelacion.error.message}</p>}
    {cancelacion.data && <section aria-label="Cotizaci?n de cancelaci?n" className="grid gap-2 rounded-lg border p-4">
      <h3 className="font-semibold">Cancelaci?n anticipada al {cancelacion.data.fechaCorte}</h3>
      <dl className="grid grid-cols-2 gap-2">
        <dt>Capital pendiente</dt><dd>USD {cancelacion.data.capitalPendiente}</dd>
        <dt>Inter?s vencido</dt><dd>USD {cancelacion.data.interesVencido}</dd>
        <dt>Inter?s ordinario devengado</dt><dd>USD {cancelacion.data.interesOrdinarioNoVencido}</dd>
        <dt>Mora</dt><dd>USD {cancelacion.data.moraPendiente}</dd>
        <dt>Seguros vencidos</dt><dd>USD {cancelacion.data.segurosVencidos}</dd>
        <dt>Impuestos vencidos</dt><dd>USD {cancelacion.data.impuestosVencidos}</dd>
        <dt>Total a cancelar</dt><dd>USD {cancelacion.data.totalCancelacion}</dd>
      </dl>
      <Button type="button" disabled={pago.isPending} onClick={() => {
        const cotizacion = cancelacion.data
        if (cotizacion) pago.mutate({
          credito: cotizacion.credito, cuenta: cotizacion.cuenta, monto: cotizacion.totalCancelacion, tipo: 'Cancelacion',
        })
      }}>
        {pago.isPending ? 'Procesando?' : 'Confirmar d?bito de cancelaci?n'}
      </Button>
    </section>}
    {vista.isError && <p role="alert">{vista.error.message}</p>}
    {vista.data && <div className="grid gap-3 rounded-lg border p-4">
      <p>Total exigible al <time dateTime={vista.data.fechaContable}>{vista.data.fechaContable}</time> · USD {vista.data.totalExigible}</p>
      <DistribucionPago aplicaciones={vista.data.aplicaciones} />
      <Button type="button" disabled={pago.isPending} onClick={() => vista.data && pago.mutate(vista.data.entrada)}>
        {pago.isPending ? 'Procesando…' : 'Confirmar débito'}
      </Button>
    </div>}
    {pago.isError && <p role="alert">{pago.error.message}</p>}
    {pago.data && <div role="status" className="grid gap-3 rounded-lg border p-4">
      <h3 className="font-semibold">Pago registrado</h3>
      <dl className="grid grid-cols-2 gap-2">
        <dt>Comprobante</dt><dd>{pago.data.numeroComprobante}</dd>
        <dt>Transacción</dt><dd>{pago.data.idTransaccion}</dd>
        <dt>Monto</dt><dd>USD {pago.data.monto}</dd>
        <dt>Estado</dt><dd>{pago.data.estado}{pago.data.repetida ? ' (respuesta idempotente)' : ''}</dd>
      </dl>
      <DistribucionPago aplicaciones={pago.data.aplicaciones} />
      {pago.data.creditoCancelado && pago.variables && <Button
        type="button"
        disabled={certificado.isPending}
        onClick={() => pago.variables && certificado.mutate(pago.variables.credito)}
      >
        Descargar certificado de cancelación
      </Button>}
      {certificado.isError && <p role="alert">No se pudo descargar el certificado.</p>}
    </div>}
  </section>
}
