import { estadoCredito } from '@/features/credito/presentacion'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Tabs } from 'radix-ui'
import { useQuery } from '@tanstack/react-query'
import { apiClient, toApiError } from '@/shared/api'
import { useAuthStore } from '@/features/auth'
import { Button, Input } from '@/shared/ui'
import { TablaCredito } from '@/features/credito/TablaCredito'
import { ExpedienteCredito } from '@/features/credito/ExpedienteCredito'

type Operacion = {
  idTransaccion: string
  idTransaccionOriginal: string | null
  tipo: string
  usuarioId: number
  idAgencia: string | null
  fechaHora: string
  fechaContable: string
  monto: string
  auditoria: {
    idEvento: string
    traceId: string | null
    usuarioId: number | null
    idAgencia: string | null
    rolesWorkOs: string | null
    nivel?: number | null
    principal?: string | null
    solca?: string | null
    motivo: string | null
    fechaUtc: string
  }[]
}

type Cuota = {
  idCuota: number; numero: number; vencimiento: string; capital: string; capitalAbonado: string
  interes: string; interesPagado: string; seguros: string; segurosPagados: string
  impuestos: string; impuestosPagados: string; estado: string
  importeOriginal?: string; totalAbonado?: string; importePendiente?: string
}
type Pago = { idTransaccion: number; fechaPago: string; monto: string; estado: string }
type Evento = {
  auditoria?: Operacion['auditoria']
  tipo: string
  fechaUtc: string
  referencia?: string | null
  usuarioId?: number | null
  nivel?: number | null
  motivo?: string | null
  estadoAnterior?: string | null
  estadoNuevo?: string | null
}
type Seguimiento = {
  idCredito: number; numeroCredito: string; idSolicitud: number; idCliente: number
  idAgencia: string; montoOriginal: string; capitalPendiente: string; tasaNominalAnual: string
  estado: string; estadoCartera: string; condicion: string; fechaDesembolso: string
  debitoAutomatico?: boolean
  calificacionCorte?: { anio: number; mes: number; categoria: string; provision: string } | null
  fechaCancelacion: string | null; cuotas: Cuota[]; pagos: Pago[]; historial: Evento[]
}
type Liquidacion = {
  totalCancelacion?: string; interesOrdinarioNoVencido?: string
  idCredito: number; fechaCorte: string; capitalPendiente: string; principalVencido: string
  interesVencido: string; segurosVencidos: string; impuestosVencidos: string
  moraPendiente: string; totalExigibleVencido: string; incluyeInteresFuturo: boolean
}
type PeriodoMora = {
  idMora: number; numeroCuota: number; fechaCalculo: string; capitalVencido: string
  tasaMoraAnual: string; diasMora: number; recargoMora: string; estado: string
  fechaInicioMora: string | null; fechaFinMora: string | null; fechaLiquidacion: string | null
}

const fechaEcuador = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())

export function SeguimientoCredito() {
  const locale = LOCALES[useLanguage()]
  const moneda = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const localize = useTranslateKnown()
  const t = useTranslate()
  const [params, cambiarParams] = useSearchParams()
  const ubicacion = useLocation()
  const pedida = params.get('credito') ?? ''
  const consultado = /^[1-9][0-9]{0,18}$/.test(pedida) ? pedida : ''
  const fechaSolicitada = params.get('fechaCorte') ?? ''
  const fechaIso = /^\d{4}-\d{2}-\d{2}$/
  const corte = fechaIso.test(fechaSolicitada) ? fechaSolicitada : fechaEcuador()
  const usuario = useAuthStore(estado => estado.user)
  const alcance = [usuario?.idUsuario, usuario?.idAgencia]
  const claveFormulario = consultado + ':' + corte
  const consultas = useQuery({
    queryKey: ['creditos', 'seguimiento', consultado, ...alcance],
    enabled: Boolean(consultado),
    queryFn: async ({ signal }) => {
      const id = encodeURIComponent(consultado)
      const [seguimiento, mora] = await Promise.all([
        apiClient.get<Seguimiento>(`/api/v1/creditos/${id}/seguimiento`, { signal }),
        apiClient.get<PeriodoMora[]>(`/api/v1/creditos/${id}/mora`, { signal }),
      ])
      return { seguimiento: seguimiento.data, mora: mora.data }
    },
  })

  const liquidacion = useQuery({
    queryKey: ['creditos', 'liquidacion', consultado, corte, ...alcance],
    enabled: consultas.data?.seguimiento != null,
    queryFn: async ({ signal }) => (await apiClient.get<Liquidacion>(
      `/api/v1/creditos/${encodeURIComponent(consultado)}/liquidacion`,
      { params: { fechaCorte: corte }, signal },
    )).data,
  })

  const operaciones = useQuery({
    queryKey: ['creditos', 'operaciones', consultado, ...alcance],
    enabled: consultas.data?.seguimiento != null,
    queryFn: async ({ signal }) => (await apiClient.get<Operacion[]>(
      `/api/v1/creditos/${encodeURIComponent(consultado)}/operaciones`, { signal },
    )).data,
  })

  const seguimiento = consultas.data?.seguimiento
  const hoy = fechaEcuador()
  const proxima = seguimiento?.cuotas.filter(c =>
    c.vencimiento >= hoy && !['PAGADA', 'CANCELADA'].includes(c.estado),
  ).sort((a, b) => a.vencimiento.localeCompare(b.vencimiento) || a.numero - b.numero)[0]

  return <section aria-labelledby="seguimiento-title" className="grid gap-4">
    <h2 id="seguimiento-title" className="text-xl font-semibold">{t("Seguimiento y liquidación a una fecha")}</h2>
    <form key={claveFormulario} className="grid max-w-xl items-end gap-3 sm:grid-cols-3" onSubmit={event => {
      event.preventDefault()
      const datos = new FormData(event.currentTarget)
      const credito = String(datos.get('credito') ?? '').trim()
      const fechaCorte = String(datos.get('fechaCorte') ?? '')
      if (/^[1-9][0-9]{0,18}$/.test(credito) && fechaIso.test(fechaCorte)) {
        cambiarParams({ credito, fechaCorte }, { state: ubicacion.state })
      }
    }}>
      <label htmlFor="seguimiento-credito-id">{t("Identificador de crédito")}
        <Input id="seguimiento-credito-id" name="credito" defaultValue={consultado} inputMode="numeric"
          pattern="[1-9][0-9]{0,18}" required />
      </label>
      <label htmlFor="seguimiento-fecha-corte">{t("Fecha de corte")}
        <Input id="seguimiento-fecha-corte" name="fechaCorte" type="date" defaultValue={corte} required />
      </label>
      <Button type="submit">{t("Consultar")}</Button>
    </form>
    {consultas.isFetching && <p role="status">{t("Consultando crédito…")}</p>}
    {consultas.data && ubicacion.state?.cliente === consultas.data.seguimiento.idCliente && (
      <Link className="w-fit text-link underline" to={`/clientes-busqueda/${consultas.data.seguimiento.idCliente}#ficha-cartera`}>
        {t("Volver a los créditos del cliente")}
      </Link>
    )}
    {consultas.isError && <p role="alert">{toApiError(consultas.error).message}</p>}
    {consultas.data && <Tabs.Root key={[consultado, ...alcance].join(':')} defaultValue="resumen" activationMode="manual">
      <Tabs.List aria-label={t("Detalle del crédito")} className="flex flex-wrap gap-2 border-b border-border pb-2">
        {[
          ['resumen', 'Resumen'], ['planes', 'Plan de amortización'], ['pagos', 'Cuotas y pagos'],
          ['mora', 'Mora'], ['garantias', 'Garantías'], ['documentos', 'Documentos'],
          ['historial', 'Historial'], ['liquidacion', 'Liquidación'],
          ...(consultas.data.seguimiento.calificacionCorte ? [['clasificacion', 'Clasificación y provisiones']] : []),
        ].map(([id, nombre]) => <Tabs.Trigger key={id} value={id}
          className="rounded-md px-3 py-2 text-sm font-medium text-heading hover:bg-muted data-[state=active]:bg-muted data-[state=active]:font-bold data-[state=active]:underline focus-visible:outline-2">
          {localize(nombre)}
        </Tabs.Trigger>)}
      </Tabs.List>
      <Tabs.Content value="resumen" className="mt-4 grid gap-3 focus-visible:outline-2">
      <div className="rounded-lg border p-4">
        <h3 className="font-semibold">{t("Crédito")} {consultas.data.seguimiento.numeroCredito}</h3>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <dt>{t("Estado")}</dt><dd>{estadoCredito(t, consultas.data.seguimiento.estado)}</dd>
          <dt>{t("Monto original")}</dt><dd>{moneda.format(Number(consultas.data.seguimiento.montoOriginal))}</dd>
          <dt>{t("Capital pendiente actual")}</dt><dd>{moneda.format(Number(consultas.data.seguimiento.capitalPendiente))}</dd>
          {proxima && <>
            <dt>{t("Próxima cuota")}</dt><dd>{t("Cuota")} {proxima.numero} · {proxima.vencimiento}</dd>
          </>}
          {consultas.data.seguimiento.debitoAutomatico !== undefined && <>
            <dt>{t("Débito automático")}</dt>
            <dd>{consultas.data.seguimiento.debitoAutomatico ? t("Autorizado") : t("Sin autorización")}</dd>
          </>}
          <dt>{t("Condición")}</dt><dd>{consultas.data.seguimiento.condicion}</dd>
          <dt>{t("Desembolso")}</dt><dd>{consultas.data.seguimiento.fechaDesembolso}</dd>
        </dl>
      </div>
      {liquidacion.data && <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
        <p>{t("Para ponerse al día")} <strong className="block">USD {liquidacion.data.totalExigibleVencido}</strong></p>
        {liquidacion.data.totalCancelacion && <p>{t("Para cancelar totalmente")} <strong className="block">USD {liquidacion.data.totalCancelacion}</strong></p>}
      </div>}
      </Tabs.Content>
      <Tabs.Content value="clasificacion" className="mt-4 focus-visible:outline-2">
        {consultas.data.seguimiento.calificacionCorte && <dl className="grid gap-2 rounded-lg border p-4 sm:grid-cols-3">
          <div><dt>{t("Categoría")}</dt><dd>{consultas.data.seguimiento.calificacionCorte.categoria}</dd></div>
          <div><dt>{t("Provisión contabilizada")}</dt><dd>USD {consultas.data.seguimiento.calificacionCorte.provision}</dd></div>
          <div><dt>{t("Fecha de corte")}</dt><dd>{String(consultas.data.seguimiento.calificacionCorte.mes).padStart(2, '0')}/{consultas.data.seguimiento.calificacionCorte.anio}</dd></div>
        </dl>}
      </Tabs.Content>
      {(['planes', 'garantias', 'documentos'] as const).map(seccion => <Tabs.Content key={seccion} value={seccion} className="mt-4 focus-visible:outline-2">
        <ExpedienteCredito id={consultado} seccion={seccion} />
      </Tabs.Content>)}
      <Tabs.Content value="liquidacion" className="mt-4 focus-visible:outline-2">
      {liquidacion.isError && <p role="alert">{liquidacion.error.message}</p>}
      {liquidacion.data && <div className="rounded-lg border p-4">
        <h3 className="font-semibold">{t("Exigible vencido al")} {liquidacion.data.fechaCorte}</h3>
        <p>USD {liquidacion.data.totalExigibleVencido}</p>
        <p>{t("Capital pendiente: USD")} {liquidacion.data.capitalPendiente}{t("; principal vencido: USD")} {liquidacion.data.principalVencido}{t("; interés vencido: USD")} {liquidacion.data.interesVencido}{t("; seguros: USD")} {liquidacion.data.segurosVencidos}{t("; impuestos: USD")} {liquidacion.data.impuestosVencidos}{t("; mora: USD")} {liquidacion.data.moraPendiente}.</p>
        {liquidacion.data.totalCancelacion !== undefined && <>
          <h3 className="font-semibold">{t("Cancelación total al")} {liquidacion.data.fechaCorte}</h3>
          <p>USD {liquidacion.data.totalCancelacion}</p>
          <p>{t("Interés ordinario devengado del período vigente: USD")} {liquidacion.data.interesOrdinarioNoVencido}</p>
        </>}
      </div>}
      </Tabs.Content>
      <Tabs.Content value="pagos" className="mt-4 grid gap-4 focus-visible:outline-2">
      <TablaCredito caption={t("Plan de cuotas y valores pagados")} columns={[t("Cuota"), t("Vence"), t("Estado"), t("Importe de cuota"), t("Abonado"), t("Pendiente"), t("Capital"), t("Interés"), t("Seguro"), t("Impuestos")]} rows={consultas.data.seguimiento.cuotas.map(c => ({
        id: c.idCuota,
        header: c.numero,
        cells: [
          c.vencimiento, estadoCredito(t, c.estado),
          c.importeOriginal ?? '—', c.totalAbonado ?? '—', c.importePendiente ?? '—',
          `${c.capital} / ${c.capitalAbonado}`, `${c.interes} / ${c.interesPagado}`, `${c.seguros} / ${c.segurosPagados}`, `${c.impuestos} / ${c.impuestosPagados}`,
        ],
      }))} />
      <TablaCredito caption={t("Pagos y reversos")} columns={[t("Transacción"), t("Fecha"), t("Monto"), t("Estado")]} rows={consultas.data.seguimiento.pagos.map(p => ({
        id: p.idTransaccion,
        header: p.idTransaccion,
        cells: [p.fechaPago, p.monto, estadoCredito(t, p.estado)],
      }))} />
      </Tabs.Content>
      <Tabs.Content value="mora" className="mt-4 focus-visible:outline-2">
      <section aria-labelledby="mora-credito-title" className="grid gap-2 rounded-lg border p-4">
        <h3 id="mora-credito-title" className="font-semibold">{t("Mora por cuota y período")}</h3>
        {consultas.data.mora.length === 0
          ? <p>{t("No hay períodos de mora registrados para este crédito.")}</p>
          : <TablaCredito caption={t("Historial de mora calculada")} columns={[t("Cuota"), t("Período"), t("Capital vencido"), t("Tasa anual"), t("Días"), t("Mora calculada"), t("Estado"), t("Liquidación")]} rows={consultas.data.mora.map(m => ({
            id: m.idMora,
            header: m.numeroCuota,
            cells: [
              m.fechaInicioMora && m.fechaFinMora
                ? `${m.fechaInicioMora} - ${m.fechaFinMora} (${m.fechaCalculo})`
                : m.fechaCalculo,
              `USD ${m.capitalVencido}`,
              new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 6 }).format(Number(m.tasaMoraAnual)),
              m.diasMora,
              `USD ${m.recargoMora}`,
              estadoCredito(t, m.estado),
              m.fechaLiquidacion ?? 'Pendiente',
            ],
          }))} />}
      </section>
      </Tabs.Content>
      <Tabs.Content value="historial" className="mt-4 grid gap-4 focus-visible:outline-2">
      <section aria-labelledby="operaciones-credito-title" className="grid gap-2 rounded-lg border p-4">
        <h3 id="operaciones-credito-title" className="font-semibold">{t("Operaciones y auditoría")}</h3>
        {operaciones.isPending && <p role="status">{t("Cargando operaciones...")}</p>}
        {operaciones.isError && <p role="alert">{t("No se pudo consultar la trazabilidad de operaciones.")}</p>}
        {operaciones.data?.length === 0 && <p>{t("No hay operaciones vinculadas al crédito.")}</p>}
        <ul className="grid gap-3">
          {operaciones.data?.map(operacion => (
            <li key={operacion.idTransaccion} className="rounded border p-3">
              <p>{operacion.tipo.replaceAll('_', ' ')} {t("· Transacción")} {operacion.idTransaccion} · USD {operacion.monto}</p>
              <p><time dateTime={operacion.fechaHora}>{operacion.fechaHora}</time> {t("· Fecha contable")} {operacion.fechaContable}</p>
              <p>{t("Operador")} {operacion.usuarioId} {t("· Agencia")} {operacion.idAgencia ?? t("Sin registro")}</p>
              {operacion.idTransaccionOriginal && <p>{t("Transacción original")} {operacion.idTransaccionOriginal}</p>}
              {operacion.auditoria.length === 0
                ? <p>{t("Sin evidencia vinculada en la bitácora.")}</p>
                : <ul>{operacion.auditoria.map(evento => (
                  <li key={evento.idEvento}>
                    <p>{t("Evento")} {evento.idEvento} · <time dateTime={evento.fechaUtc}>{evento.fechaUtc}</time></p>
                    {evento.traceId && <p>Trace ID {evento.traceId}</p>}
                    {evento.rolesWorkOs && <p>{t("Roles registrados:")} {evento.rolesWorkOs}</p>}
                    {evento.nivel != null && <p>{t("Nivel")} {evento.nivel}</p>}
                    {evento.principal != null && <p>{t("Principal USD")} {evento.principal}</p>}
                    {evento.solca != null && <p>SOLCA USD {evento.solca}</p>}
                    {evento.motivo && <p>{evento.motivo}</p>}
                  </li>
                ))}</ul>}
            </li>
          ))}
        </ul>
      </section>
      <ul aria-label={t("Historial del crédito")}>
        {consultas.data.seguimiento.historial.map((evento, i) => (
          <li key={evento.referencia ?? `${evento.fechaUtc}-${i}`}>
            <p><time dateTime={evento.fechaUtc}>{evento.fechaUtc}</time> · {evento.tipo}</p>
            {evento.usuarioId != null && <p>{t("Operador")} {evento.usuarioId}</p>}
            {evento.nivel != null && <p>{t("Nivel")} {evento.nivel}</p>}
            {evento.motivo && <p>{evento.motivo}</p>}
            {evento.estadoNuevo && <p>{estadoCredito(t, evento.estadoAnterior)} → {estadoCredito(t, evento.estadoNuevo)}</p>}
            {(evento.referencia?.startsWith('decision:') || evento.referencia?.startsWith('confirmacion:') || evento.referencia?.startsWith('estado-solicitud:')) && (
              evento.auditoria?.length
                ? <ul>{evento.auditoria.map(evidencia => (
                  <li key={evidencia.idEvento}>
                    <p>{t("Evento")} {evidencia.idEvento}{evidencia.traceId && ` · Trace ID ${evidencia.traceId}`}</p>
                    {evidencia.idAgencia && <p>{t("Agencia")} {evidencia.idAgencia}</p>}
                    {evidencia.nivel != null && evidencia.nivel !== evento.nivel && <p>{t("Nivel")} {evidencia.nivel}</p>}
                    {evidencia.principal != null && <p>{t("Monto USD")} {evidencia.principal}</p>}
                  </li>
                ))}</ul>
                : <p>{t("Sin evidencia vinculada en la bitácora.")}</p>
            )}
          </li>
        ))}
      </ul>
      </Tabs.Content>
    </Tabs.Root>}
  </section>
}
