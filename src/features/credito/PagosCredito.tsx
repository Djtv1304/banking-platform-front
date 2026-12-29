import { estadoCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'
import { VencimientoCuota, type FechasCuota } from '@/features/credito/VencimientoCuota'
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
type CuotaPlan = { numero: number; capital: string; interes: string; valor: string } & FechasCuota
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
  const t = useTranslate()
  return <TablaCredito caption={t("Distribución del pago")} columns={[t("Cuota"), t("Mora"), t("Interés"), t("Seguro"), t("Impuestos"), t("Capital"), t("Total")]} rows={aplicaciones.map(fila => ({
    id: fila.idCuota,
    header: fila.numeroCuota,
    cells: [fila.mora, fila.interes, fila.seguros, fila.impuestos, fila.capital, fila.total],
  }))} />
}

function PlanAbono({ nombre, cuotas }: { nombre: string; cuotas: CuotaPlan[] }) {
  const t = useTranslate()
  return <TablaCredito caption={nombre} columns={[t("Cuota"), t("Vencimiento"), t("Capital"), t("Interés"), t("Total")]} rows={cuotas.map(cuota => ({
    id: cuota.numero, header: cuota.numero, cells: [<VencimientoCuota {...cuota} />, cuota.capital, cuota.interes, cuota.valor],
  }))} />
}

export function PagosCredito() {
  const t = useTranslate()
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
    <h2 id="pago-cuota-title" className="text-xl font-semibold">{t("Cobrar cuota de crédito")}</h2>
    <p>{t("El cobro se debita de la cuenta del titular. Los pagos se aplican a las cuotas exigibles más antiguas.")}</p>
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
      <label htmlFor="pago-credito-id">{t("Identificador de crédito")}</label>
      <Input id="pago-credito-id" name="credito" inputMode="numeric" pattern="[1-9][0-9]{0,18}" disabled={ocupado} required />
      <label htmlFor="pago-credito-cuenta">{t("Cuenta de débito del titular")}</label>
      <Input id="pago-credito-cuenta" name="cuenta" inputMode="numeric" pattern="[1-9][0-9]{0,9}" disabled={ocupado} required />
      <label htmlFor="pago-credito-monto">{t("Monto USD")}</label>
      <Input id="pago-credito-monto" name="monto" inputMode="decimal" pattern="[0-9]{1,14}(\.[0-9]{1,2})?" disabled={ocupado} required />
      <Button type="submit" disabled={ocupado}>
        {vista.isPending ? t("Consultando…") : t("Previsualizar pago")}
      </Button>
      <Button type="submit" value="cancelacion" formNoValidate disabled={ocupado}>
        {cancelacion.isPending ? t("Calculando…") : t("Consultar cancelación anticipada")}
      </Button>
      <label htmlFor="pago-credito-modalidad">{t("Modalidad de abono a capital")}</label>
      <select id="pago-credito-modalidad" name="modalidad" className="rounded-md border p-2" disabled={ocupado}>
        <option value="ReducirCuota">{t("Mantener plazo y reducir cuota")}</option>
        <option value="ReducirPlazo">{t("Mantener cuota y reducir plazo")}</option>
      </select>
      <Button type="submit" value="abono" disabled={ocupado}>{t("Comparar planes del abono")}</Button>
      <Button type="submit" value="historial" formNoValidate disabled={ocupado}>{t("Consultar historial de abonos")}</Button>
    </form>
    {historial.isError && <p role="alert">{historial.error.message}</p>}
    {historial.data && <section aria-label={t("Historial de abonos")}>
      {historial.data.abonos.length === 0 ? <p>{t("El crédito aún no tiene abonos a capital.")}</p> :
        <TablaCredito caption={t("Historial de abonos")} columns={[t("Transacción"), t("Fecha"), t("Capital USD"), t("Motivo"), t("Estado"), t("Plan")]}
          rows={historial.data.abonos.map(fila => ({
            id: fila.idTransaccion, header: fila.idTransaccion,
            cells: [fila.fecha, fila.monto, fila.motivo, fila.reversadoDesde ? `Reversado el ${fila.reversadoDesde}` : 'Aplicado',
              <Button type="button" disabled={certificado.isPending} onClick={() => historial.data &&
                certificado.mutate({ idCredito: historial.data.credito, version: fila.versionPlan })}>{t("PDF v")}{fila.versionPlan}</Button>],
          }))} />}
    </section>}
    {abono.isError && <p role="alert">{abono.error.message}</p>}
    {abono.data && <section aria-label={t("Comparación de planes de amortización")} className="grid gap-3">
      <p>{t("Abono de USD")} {abono.data.entrada.monto} {t("al")} {abono.data.fechaCorte}</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <PlanAbono nombre={`${t("Plan vigente")} v${abono.data.versionAnterior}`} cuotas={abono.data.anterior} />
        <PlanAbono nombre={t("Plan propuesto")} cuotas={abono.data.nuevo} />
      </div>
      <Button type="button" disabled={pago.isPending} onClick={() => {
        if (abono.data) pago.mutate({ ...abono.data.entrada, tipo: 'AbonoCapital', huellaPlan: abono.data.huellaPlan })
      }}>{t("Confirmar abono a capital")}</Button>
    </section>}
    {cancelacion.isError && <p role="alert">{cancelacion.error.message}</p>}
    {cancelacion.data && <section aria-label={t("Cotización de cancelación")} className="grid gap-2 rounded-lg border p-4">
      <h3 className="font-semibold">{t("Cancelación anticipada al")} {cancelacion.data.fechaCorte}</h3>
      <dl className="grid grid-cols-2 gap-2">
        <dt>{t("Capital pendiente")}</dt><dd>USD {cancelacion.data.capitalPendiente}</dd>
        <dt>{t("Interés vencido")}</dt><dd>USD {cancelacion.data.interesVencido}</dd>
        <dt>{t("Interés ordinario devengado")}</dt><dd>USD {cancelacion.data.interesOrdinarioNoVencido}</dd>
        <dt>{t("Mora")}</dt><dd>USD {cancelacion.data.moraPendiente}</dd>
        <dt>{t("Seguros vencidos")}</dt><dd>USD {cancelacion.data.segurosVencidos}</dd>
        <dt>{t("Impuestos vencidos")}</dt><dd>USD {cancelacion.data.impuestosVencidos}</dd>
        <dt>{t("Total a cancelar")}</dt><dd>USD {cancelacion.data.totalCancelacion}</dd>
      </dl>
      {!efectivo && efectivoPermitido.cancelacion && <Button type="button" disabled={pago.isPending} onClick={() => setEfectivo(true)}>
        {t("Pagar en efectivo en ventanilla")}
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
        {pago.isPending ? t("Procesando…") : t("Confirmar débito de cancelación")}
      </Button>
    </section>}
    {vista.isError && <p role="alert">{vista.error.message}</p>}
    {vista.data && <div className="grid gap-3 rounded-lg border p-4">
      <p>{t("Total exigible al")} <time dateTime={vista.data.fechaContable}>{vista.data.fechaContable}</time> · USD {vista.data.totalExigible}</p>
      <DistribucionPago aplicaciones={vista.data.aplicaciones} />
      {!efectivo && efectivoPermitido.cuota && <Button type="button" disabled={pago.isPending}
        onClick={() => setEfectivo(true)}>{t("Pagar cuota en efectivo")}</Button>}
      {efectivo && efectivoPermitido.cuota && <CancelacionEfectivo cuota credito={vista.data.entrada.credito}
        cuenta={vista.data.entrada.cuenta} monto={vista.data.entrada.monto} alBloquearOperacion={setEfectivoEnCurso}
        descargandoCertificado={certificado.isPending}
        alDescargarCertificado={() => vista.data && certificado.mutate({ idCredito: vista.data.entrada.credito })} />}
      <Button type="button" hidden={efectivo} disabled={pago.isPending} onClick={() => vista.data && pago.mutate(vista.data.entrada)}>
        {pago.isPending ? t("Procesando…") : t("Confirmar débito")}
      </Button>
    </div>}
    {pago.isError && <p role="alert">{pago.error.message}</p>}
    {pago.data && <div role="status" className="grid gap-3 rounded-lg border p-4">
      <h3 className="font-semibold">{t("Pago registrado")}</h3>
      <dl className="grid grid-cols-2 gap-2">
        <dt>{t("Comprobante")}</dt><dd>{pago.data.numeroComprobante}</dd>
        <dt>{t("Transacción")}</dt><dd>{pago.data.idTransaccion}</dd>
        <dt>{t("Monto")}</dt><dd>USD {pago.data.monto}</dd>
        <dt>{t("Estado")}</dt><dd>{estadoCredito(t, pago.data.estado)}{pago.data.repetida ? " " + t("(respuesta idempotente)") : ''}</dd>
        {pago.data.versionPlan !== undefined && <><dt>{t("Versión del plan")}</dt><dd>{pago.data.versionPlan}</dd></>}
      </dl>
      <DistribucionPago aplicaciones={pago.data.aplicaciones} />
      {pago.data.creditoCancelado && pago.variables && <Button
        type="button"
        disabled={certificado.isPending}
        onClick={() => pago.variables && certificado.mutate({ idCredito: pago.variables.credito })}
      >
        {t("Descargar certificado de cancelación")}
      </Button>}
      {pago.data.versionPlan !== undefined && <Button type="button" disabled={certificado.isPending}
        onClick={() => pago.data && pago.variables && certificado.mutate({
          idCredito: pago.variables.credito, version: pago.data.versionPlan,
        })}>{t("Descargar plan del abono")}</Button>}
    </div>}
    {certificado.isError && <p role="alert">{t("No se pudo descargar el documento.")}</p>}
  </section>
}
