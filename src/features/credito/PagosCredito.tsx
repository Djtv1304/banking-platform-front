import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'
import { CancelacionEfectivo } from '@/features/credito/CancelacionEfectivo'
import { cobroEnEfectivo } from '@/features/credito/cobro-efectivo'
import { permiteModulo, useAuthStore } from '@/features/auth'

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
  versionPlan?: number
}

type Modalidad = 'ReducirCuota' | 'ReducirPlazo'
type EntradaPago = { credito: string; cuenta: string; monto: string } & (
  { tipo?: 'Cancelacion' } | { tipo: 'AbonoCapital'; modalidad: Modalidad; huellaPlan: string }
)
type SolicitudAbono = Pick<EntradaPago, 'credito' | 'cuenta' | 'monto'> & { modalidad: Modalidad }
type CuotaPlan = { numero: number; vencimiento: string; capital: string; interes: string; valor: string }
type ComparacionAbono = {
  fechaCorte: string; versionAnterior: number; huellaPlan: string; anterior: CuotaPlan[]; nuevo: CuotaPlan[]
}
type AbonoHistorico = {
  idTransaccion: number; fecha: string; monto: string; modalidad: Modalidad;
  motivo: string; versionPlan: number; reversadoDesde: string | null
}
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

function PlanAbono({ nombre, cuotas }: { nombre: string; cuotas: CuotaPlan[] }) {
  return <TablaCredito caption={nombre} columns={['Cuota', 'Vencimiento', 'Capital', 'Interés', 'Total']} rows={cuotas.map(cuota => ({
    id: cuota.numero, header: cuota.numero, cells: [cuota.vencimiento, cuota.capital, cuota.interes, cuota.valor],
  }))} />
}

export function PagosCredito() {
  const [efectivo, setEfectivo] = useState(false)
  const [efectivoEnCurso, setEfectivoEnCurso] = useState(false)
  const roles = useAuthStore(s => s.user?.roles)
  const permisos = useAuthStore(s => s.user?.permisos)
  const conCaja = useAuthStore(s => permiteModulo('/caja', s.user?.modulos))
  const efectivoPermitido = conCaja ? cobroEnEfectivo(roles ?? [], permisos ?? []) : { cuota: false, cancelacion: false }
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
  const abono = useMutation({
    mutationFn: async (entrada: SolicitudAbono) => {
      const { data } = await apiClient.get<ComparacionAbono>(
        `/api/v1/creditos/${entrada.credito}/pagos/abono/previsualizacion`,
        { params: { idCuentaOrigen: entrada.cuenta, monto: entrada.monto, modalidad: entrada.modalidad } },
      )
      return { ...data, entrada }
    },
  })
  const historial = useMutation({
    mutationFn: async (credito: string) => {
      const { data } = await apiClient.get<AbonoHistorico[]>(`/api/v1/creditos/${credito}/pagos/abonos`)
      return { credito, abonos: data }
    },
  })
  const pago = useMutation({
    mutationFn: async (entrada: EntradaPago) => {
      const datosAbono = entrada.tipo === 'AbonoCapital'
        ? { modalidad: entrada.modalidad, huellaPlan: entrada.huellaPlan }
        : {}
      const firma = JSON.stringify(entrada)
      const clave = ultimaPeticion.current?.firma === firma
        ? ultimaPeticion.current.clave
        : claveIdempotencia()
      ultimaPeticion.current = { firma, clave }
      const { data } = await apiClient.post<Pago>(
        `/api/v1/creditos/${encodeURIComponent(entrada.credito)}/pagos`,
        { idCuentaOrigen: Number(entrada.cuenta), monto: entrada.monto, ...(entrada.tipo && { tipo: entrada.tipo }), ...datosAbono },
        { headers: { 'Idempotency-Key': clave } },
      )
      ultimaPeticion.current = undefined
      return data
    },
    onSuccess: () => { vista.reset(); cancelacion.reset(); abono.reset(); historial.reset() },
  })
  const certificado = useMutation({
    mutationFn: async ({ idCredito, version }: { idCredito: string; version?: number }) => {
      const recurso = version === undefined ? 'certificado-cancelacion' : `pagos/abonos/${version}/plan`
      const { data } = await apiClient.get<Blob>(
        `/api/v1/creditos/${idCredito}/${recurso}`,
        { responseType: 'blob' },
      )
      const url = URL.createObjectURL(data)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = version === undefined
        ? `certificado-cancelacion-${idCredito}.pdf` : `plan-credito-${idCredito}-v${version}.pdf`
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    },
  })

  const ocupado = efectivoEnCurso || vista.isPending || pago.isPending || cancelacion.isPending || abono.isPending || historial.isPending
  return <section aria-labelledby="pago-cuota-title" className="grid max-w-5xl gap-4">
    <h2 id="pago-cuota-title" className="text-xl font-semibold">Cobrar cuota de crédito</h2>
    <p>El cobro se debita de la cuenta del titular. Los pagos se aplican a las cuotas exigibles más antiguas.</p>
    <form className="grid gap-3" onChange={() => { vista.reset(); pago.reset(); certificado.reset(); cancelacion.reset(); abono.reset(); historial.reset(); setEfectivo(false) }} onSubmit={event => {
      event.preventDefault()
      const datos = new FormData(event.currentTarget)
      const credito = String(datos.get('credito') ?? '')
      const cuenta = String(datos.get('cuenta') ?? '')
      const operacion = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
      setEfectivo(false)
      if (operacion === 'historial') {
        if (/^[1-9][0-9]{0,18}$/.test(credito)) historial.mutate(credito)
        return
      }
      abono.reset()
      historial.reset()
      if (operacion === 'cancelacion') {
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
        if (operacion === 'abono') {
          vista.reset()
          const modalidad = datos.get('modalidad')
          if (modalidad === 'ReducirCuota' || modalidad === 'ReducirPlazo') {
            abono.mutate({ credito, cuenta, monto, modalidad })
          }
        } else vista.mutate({ credito, cuenta, monto })
      }
    }}>
      <label htmlFor="pago-credito-id">Identificador de crédito</label>
      <Input id="pago-credito-id" name="credito" inputMode="numeric" pattern="[1-9][0-9]{0,18}" disabled={ocupado} required />
      <label htmlFor="pago-credito-cuenta">Cuenta de débito del titular</label>
      <Input id="pago-credito-cuenta" name="cuenta" inputMode="numeric" pattern="[1-9][0-9]{0,9}" disabled={ocupado} required />
      <label htmlFor="pago-credito-monto">Monto USD</label>
      <Input id="pago-credito-monto" name="monto" inputMode="decimal" pattern="[0-9]{1,14}(\.[0-9]{1,2})?" disabled={ocupado} required />
      <Button type="submit" disabled={ocupado}>
        {vista.isPending ? 'Consultando…' : 'Previsualizar pago'}
      </Button>
      <Button type="submit" value="cancelacion" formNoValidate disabled={ocupado}>
        {cancelacion.isPending ? 'Calculando…' : 'Consultar cancelación anticipada'}
      </Button>
      <label htmlFor="pago-credito-modalidad">Modalidad de abono a capital</label>
      <select id="pago-credito-modalidad" name="modalidad" className="rounded-md border p-2" disabled={ocupado}>
        <option value="ReducirCuota">Mantener plazo y reducir cuota</option>
        <option value="ReducirPlazo">Mantener cuota y reducir plazo</option>
      </select>
      <Button type="submit" value="abono" disabled={ocupado}>Comparar planes del abono</Button>
      <Button type="submit" value="historial" formNoValidate disabled={ocupado}>Consultar historial de abonos</Button>
    </form>
    {historial.isError && <p role="alert">{historial.error.message}</p>}
    {historial.data && <section aria-label="Historial de abonos">
      {historial.data.abonos.length === 0 ? <p>El crédito aún no tiene abonos a capital.</p> :
        <TablaCredito caption="Historial de abonos" columns={['Transacción', 'Fecha', 'Capital USD', 'Motivo', 'Estado', 'Plan']}
          rows={historial.data.abonos.map(fila => ({
            id: fila.idTransaccion, header: fila.idTransaccion,
            cells: [fila.fecha, fila.monto, fila.motivo, fila.reversadoDesde ? `Reversado el ${fila.reversadoDesde}` : 'Aplicado',
              <Button type="button" disabled={certificado.isPending} onClick={() => historial.data &&
                certificado.mutate({ idCredito: historial.data.credito, version: fila.versionPlan })}>PDF v{fila.versionPlan}</Button>],
          }))} />}
    </section>}
    {abono.isError && <p role="alert">{abono.error.message}</p>}
    {abono.data && <section aria-label="Comparación de planes de amortización" className="grid gap-3">
      <p>Abono de USD {abono.data.entrada.monto} al {abono.data.fechaCorte}</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <PlanAbono nombre={`Plan vigente v${abono.data.versionAnterior}`} cuotas={abono.data.anterior} />
        <PlanAbono nombre="Plan propuesto" cuotas={abono.data.nuevo} />
      </div>
      <Button type="button" disabled={pago.isPending} onClick={() => {
        if (abono.data) pago.mutate({ ...abono.data.entrada, tipo: 'AbonoCapital', huellaPlan: abono.data.huellaPlan })
      }}>Confirmar abono a capital</Button>
    </section>}
    {cancelacion.isError && <p role="alert">{cancelacion.error.message}</p>}
    {cancelacion.data && <section aria-label="Cotización de cancelación" className="grid gap-2 rounded-lg border p-4">
      <h3 className="font-semibold">Cancelación anticipada al {cancelacion.data.fechaCorte}</h3>
      <dl className="grid grid-cols-2 gap-2">
        <dt>Capital pendiente</dt><dd>USD {cancelacion.data.capitalPendiente}</dd>
        <dt>Interés vencido</dt><dd>USD {cancelacion.data.interesVencido}</dd>
        <dt>Interés ordinario devengado</dt><dd>USD {cancelacion.data.interesOrdinarioNoVencido}</dd>
        <dt>Mora</dt><dd>USD {cancelacion.data.moraPendiente}</dd>
        <dt>Seguros vencidos</dt><dd>USD {cancelacion.data.segurosVencidos}</dd>
        <dt>Impuestos vencidos</dt><dd>USD {cancelacion.data.impuestosVencidos}</dd>
        <dt>Total a cancelar</dt><dd>USD {cancelacion.data.totalCancelacion}</dd>
      </dl>
      {!efectivo && efectivoPermitido.cancelacion && <Button type="button" disabled={pago.isPending} onClick={() => setEfectivo(true)}>
        Pagar en efectivo en ventanilla
      </Button>}
      {efectivo && efectivoPermitido.cancelacion && <CancelacionEfectivo credito={cancelacion.data.credito} cuenta={cancelacion.data.cuenta}
        monto={cancelacion.data.totalCancelacion} alBloquearOperacion={setEfectivoEnCurso}
        descargandoCertificado={certificado.isPending}
        alDescargarCertificado={() => cancelacion.data && certificado.mutate({ idCredito: cancelacion.data.credito })} />}
      <Button type="button" disabled={pago.isPending} onClick={() => {
        const cotizacion = cancelacion.data
        if (cotizacion) pago.mutate({
          credito: cotizacion.credito, cuenta: cotizacion.cuenta, monto: cotizacion.totalCancelacion, tipo: 'Cancelacion',
        })
      }} hidden={efectivo}>
        {pago.isPending ? 'Procesando…' : 'Confirmar débito de cancelación'}
      </Button>
    </section>}
    {vista.isError && <p role="alert">{vista.error.message}</p>}
    {vista.data && <div className="grid gap-3 rounded-lg border p-4">
      <p>Total exigible al <time dateTime={vista.data.fechaContable}>{vista.data.fechaContable}</time> · USD {vista.data.totalExigible}</p>
      <DistribucionPago aplicaciones={vista.data.aplicaciones} />
      {!efectivo && efectivoPermitido.cuota && <Button type="button" disabled={pago.isPending}
        onClick={() => setEfectivo(true)}>Pagar cuota en efectivo</Button>}
      {efectivo && efectivoPermitido.cuota && <CancelacionEfectivo cuota credito={vista.data.entrada.credito}
        cuenta={vista.data.entrada.cuenta} monto={vista.data.entrada.monto} alBloquearOperacion={setEfectivoEnCurso}
        descargandoCertificado={certificado.isPending}
        alDescargarCertificado={() => vista.data && certificado.mutate({ idCredito: vista.data.entrada.credito })} />}
      <Button type="button" hidden={efectivo} disabled={pago.isPending} onClick={() => vista.data && pago.mutate(vista.data.entrada)}>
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
        {pago.data.versionPlan !== undefined && <><dt>Versión del plan</dt><dd>{pago.data.versionPlan}</dd></>}
      </dl>
      <DistribucionPago aplicaciones={pago.data.aplicaciones} />
      {pago.data.creditoCancelado && pago.variables && <Button
        type="button"
        disabled={certificado.isPending}
        onClick={() => pago.variables && certificado.mutate({ idCredito: pago.variables.credito })}
      >
        Descargar certificado de cancelación
      </Button>}
      {pago.data.versionPlan !== undefined && <Button type="button" disabled={certificado.isPending}
        onClick={() => pago.data && pago.variables && certificado.mutate({
          idCredito: pago.variables.credito, version: pago.data.versionPlan,
        })}>Descargar plan del abono</Button>}
    </div>}
    {certificado.isError && <p role="alert">No se pudo descargar el documento.</p>}
  </section>
}
