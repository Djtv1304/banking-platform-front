import { estadoCredito, ErrorInterfazCredito, errorCredito } from '@/features/credito/presentacion'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useAuthStore } from '@/features/auth'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useProductos } from '@/features/catalogos'
import { ConfirmacionCredito, PlanesCredito } from '@/features/credito/DecisionCredito'
import { GestionGarantes, OpcionesGarantes } from '@/features/credito/Garantes'
import { useGarantes } from '@/features/credito/garantes.api'
import { buscarCuentas } from '@/features/cuenta/api/cuentas.api'
import { apiClient } from '@/shared/api'
import { CamposSimulacion, ResultadosSimulacion } from '@/features/credito/SimuladorCredito'
import { simularCredito, type CondicionesSimulacion, type Simulacion } from '@/features/credito/simulacion'
import { Badge, Button, Input } from '@/shared/ui'

type Solicitud = {
  idSolicitud: number
  numeroSolicitud: string
  estado: string
  cuotaReferencial: string
}


type Cambio = {
  fechaHora: string
  observacion: string
  estadoNuevo: string | null
  valores: { cuota?: `${number}`; capacidad?: `${number}`; porcentajeCuotaCapacidad?: `${number}` | null } | null
}
const base = '/api/v1/creditos/solicitudes'

export function SolicitudesCredito({ idCliente, condicionesIniciales }: { idCliente: number; condicionesIniciales?: CondicionesSimulacion }) {
  const locale = LOCALES[useLanguage()]
  const dinero = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const t = useTranslate()
  const cache = useQueryClient()
  const usuario = useAuthStore(estado => estado.user)
  const clave = ['creditos', 'solicitudes', idCliente, usuario?.idUsuario, usuario?.idAgencia] as const
  const catalogo = useProductos('Credito', undefined, idCliente)
  const garantes = useGarantes()
  const subproductos = catalogo.data.flatMap(p => p.subproductos.map(s => ({ ...s, idTipoCredito: p.idTipoCredito })))
  const cuentas = useQuery({
    queryKey: ['creditos', 'cuentas-destino', idCliente, usuario?.idUsuario, usuario?.idAgencia],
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
        if (!producto?.idTipoCredito) throw new ErrorInterfazCredito('Selecciona un subproducto de crédito.')
        setPlan(await simularCredito({
          idSubProducto, idTipoCredito: producto.idTipoCredito,
          monto: String(condiciones.monto), plazoMeses: condiciones.plazoMeses,
          sistemaAmortizacion: condiciones.sistemaAmortizacion === 'ALEMAN' ? 'ALEMAN' : 'FRANCES',
        }))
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
    if (operacion.isPending) return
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
        <CamposSimulacion subproductos={subproductos} inicial={condicionesIniciales} />
        <label>{t("Cuenta destino")} <select className="w-full rounded-md border p-2" name="cuenta" required>
          <option value="">{t("Selecciona una cuenta de ahorro")}</option>
          {cuentas.data?.items.filter(c => c.tipoCuenta === 'Ahorro' && c.estado === 'ACTIVA').map(c =>
            <option key={c.idCuenta} value={c.idCuenta}>{c.numeroCuenta}</option>,
          )}
        </select></label>
        <label>{t("Propósito")} <Input name="proposito" maxLength={150} required /></label>
        <label>{t("Garante, si corresponde")} <select name="garante" className="w-full rounded-md border p-2">
          <OpcionesGarantes garantes={garantes.data ?? []} />
        </select></label>
        {garantes.error && <p role="alert">{errorCredito(t, garantes.error)}</p>}
        <label><input type="checkbox" name="consentimiento" required /> {t("Confirmo el consentimiento para consultar el buró")}</label>
        <label><input type="checkbox" name="licitud" required /> {t("El titular declara la licitud de los fondos")}</label>
        {plan?.condicionesSeguro && <fieldset key={plan.condicionesSeguro.huella} className="grid gap-2">
          <legend>{t("Condiciones del seguro de crédito")}</legend>
          <ul>{plan.condicionesSeguro.rubros.map(seguro => <li key={seguro.id}>
            {seguro.nombre} · {seguro.tipoCalculo === 'Porcentaje' ? `${seguro.valor} %` : dinero.format(seguro.valor)}
          </li>)}</ul>
          <label><input type="checkbox" name="consentimientoSeguro" required /> {t("El titular acepta estas condiciones del seguro.")}</label>
        </fieldset>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" value="simular" formNoValidate variant="outline" disabled={operacion.isPending}>{t("Simular")}</Button>
          <Button type="submit" disabled={operacion.isPending}>{t("Registrar y evaluar")}</Button>
        </div>
        {operacion.error && <p role="alert">{errorCredito(t, operacion.error)}</p>}
      </form>
      {plan && <ResultadosSimulacion plan={plan} />}
      <section className="grid gap-3">
        <h3 className="font-semibold">{t("Solicitudes del cliente")}</h3>
        {solicitudes.error && <p role="alert">{errorCredito(t, solicitudes.error)}</p>}
        {solicitudes.data?.length === 0 && <p>{t("El cliente aún no tiene solicitudes visibles.")}</p>}
        {solicitudes.data?.map(s => <Button key={s.idSolicitud} variant="outline" onClick={() => setSeleccion(s.idSolicitud)}>
          {s.numeroSolicitud} <Badge variant="secondary">{estadoCredito(t, s.estado)}</Badge>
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
              <label>{t("Vincular garante")} <select name="garante" required className="block rounded-md border p-2">
                <OpcionesGarantes garantes={garantes.data ?? []} />
              </select></label>
              <Button type="submit" disabled={vincular.isPending}>{t("Vincular")}</Button>
              {vincular.error && <p role="alert">{errorCredito(t, vincular.error)}</p>}
              {vincular.isSuccess && <p role="status">{t("Garante vinculado.")}</p>}
            </form>}
          <h4 className="font-semibold">{t("Historial de")} {seleccionada.numeroSolicitud}</h4>
          {historial.error && <p role="alert">{errorCredito(t, historial.error)}</p>}
          <ul className="list-inside list-disc">{historial.data?.map((c, i) => <li key={`${c.fechaHora}-${i}`}>
            {c.observacion}
            {c.valores?.cuota && c.valores.capacidad && <p className="text-sm text-muted-foreground">
              {t("Cuota")} {dinero.format(c.valores.cuota)} {t("· Capacidad")} {dinero.format(c.valores.capacidad)}
              {c.valores.porcentajeCuotaCapacidad != null && ` · ${Number(c.valores.porcentajeCuotaCapacidad).toFixed(2)} %`}
            </p>}
          </li>)}</ul>
          {['REGISTRADA', 'REVISION_MANUAL', 'APROBADA'].includes(seleccionada.estado) &&
            <form onSubmit={e => { e.preventDefault(); desistir.mutate(new FormData(e.currentTarget).get('motivo')) }}>
              <label>{t("Motivo del desistimiento")} <Input name="motivo" maxLength={150} required /></label>
              <Button className="mt-2" variant="outline" type="submit" disabled={desistir.isPending}>{t("Desistir")}</Button>
              {desistir.error && <p role="alert">{errorCredito(t, desistir.error)}</p>}
            </form>}
        </>}
      </section>
    </div>
  )
}
