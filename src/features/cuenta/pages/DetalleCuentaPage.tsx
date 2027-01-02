import { NumeroCuenta } from '@/features/cuenta/components/NumeroCuenta'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { ArrowLeft, FileText, Gauge, RefreshCw } from 'lucide-react'
import { Tabs } from 'radix-ui'

import { toApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Button, ErrorApi } from '@/shared/ui'
import { PestanaHistorial } from '@/features/auditoria'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { agregarAutorizado, anularApertura, consultarEventosCuenta, finalizarAutorizado, type RolAutorizado } from '@/features/cuenta/api/apertura.api'
import type { Cuenta } from '@/features/cuenta/api/cuentas.contract'
import { Aviso, Cargando } from '@/features/cuenta/components/Aviso'
import { CambiarEstadoCuenta } from '@/features/cuenta/components/CambiarEstadoCuenta'
import { CertificadosCuenta } from '@/features/cuenta/components/CertificadosCuenta'
import { CierreCuenta } from '@/features/cuenta/components/CierreCuenta'
import { CambioSubproductoDialog } from '@/features/cuenta/components/CambioSubproductoDialog'
import { EstadoCuentaBadge } from '@/features/cuenta/components/EstadoCuentaBadge'
import { InteresesCuenta } from '@/features/cuenta/components/InteresesCuenta'
import { useAutorizadosCuenta, useCuenta, useIdCliente, useNombresCuenta, useSaldoCuenta } from '@/features/cuenta/hooks/useCuentas'
import { usePermisosCupos } from '@/features/cuenta/hooks/useCupos'
import { leerIdCuenta } from '@/features/cuenta/lib/filtros'
import { puedeVerEstadoCuenta } from '@/features/cuenta/lib/permisos'
import { esDeCertificados, formatearFechaConsulta, formatearMonto, OPCIONES_ESTADO } from '@/features/cuenta/lib/formato'
import { MovimientosCuenta } from '@/features/cuenta/pages/MovimientosCuentaPage'
import { RetencionesCuenta } from '@/features/cuenta/components/RetencionesCuenta'

const cardClassName = 'flex flex-col gap-6 rounded-3xl border border-border bg-card p-6 sm:p-8'
const tabClassName = 'rounded-lg border border-border px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground'

/** CTA-03 (datos) y CTA-04 (saldos) de una cuenta en cualquier estado */
export function DetalleCuentaPage() {
  const t = useTranslate()
  const { idCuenta: param } = useParams()
  // Un id no numérico o ≤ 0 no llega a la API: se trata igual que una cuenta inexistente
  const idCuenta = leerIdCuenta(param)
  const cuenta = useCuenta(idCuenta)

  const contenido = (() => {
    if (idCuenta === null || (cuenta.isError && toApiError(cuenta.error).status === 404)) {
      return (
        <SinDetalle>
          <Aviso>{t("Cuenta inexistente o fuera de tu alcance de consulta.")}</Aviso>
        </SinDetalle>
      )
    }
    if (cuenta.isError) {
      return (
        <SinDetalle>
          <ErrorApi error={cuenta.error} />
        </SinDetalle>
      )
    }
    if (cuenta.isPending) {
      return (
        <SinDetalle>
          <Cargando texto={t("Cargando la cuenta…")} />
        </SinDetalle>
      )
    }
    return <DetalleCuenta key={cuenta.data.idCuenta} cuenta={cuenta.data} />
  })()

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Button asChild variant="ghost" size="lg" className="-ml-2.5 w-fit rounded-lg text-muted-foreground">
        <Link to="/cuentas">
          <ArrowLeft />
          {t("Volver a la búsqueda")}
        </Link>
      </Button>
      {contenido}
    </div>
  )
}

/** Carga, error o cuenta inexistente: mismo título, sin datos */
function SinDetalle({ children }: { children: ReactNode }) {
  const t = useTranslate()
  return (
    <>
      <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Detalle de la cuenta")}</h1>
      {children}
    </>
  )
}

function DetalleCuenta({ cuenta }: { cuenta: Cuenta }) {
  const t = useTranslate()
  const nombres = useNombresCuenta()
  const cupos = usePermisosCupos()
  const usuario = useAuthStore(state => state.user)
  const puedeAbrir = usePuedeFuncion('cuentas.abrir', !!usuario?.roles?.some(rol => rol === 'ASESOR' || rol === 'ADMIN'))
  const mismaAgencia = usuario?.idAgencia === cuenta.idAgencia
  // El cajero consulta las cuentas de toda la cooperativa; operar sigue exigiendo la misma agencia
  const lectura = mismaAgencia || (usuario?.roles.includes('CAJERO') ?? false)
  const supervisor = usuario?.roles.includes('SUPERVISOR') ?? false
  const asesor = usuario?.roles.includes('ASESOR') ?? false
  const cumplimiento = usuario?.roles.includes('CUMPLIMIENTO') ?? false
  const admin = usuario?.roles.includes('ADMIN') ?? false
  const certificados = esDeCertificados(cuenta)
  const puedeConsultarCierre = usePuedeFuncion('cuentas.cierre.consultar', asesor || supervisor || admin || cumplimiento)
  const puedeConsultarCuenta = usePuedeFuncion('cuentas.consultar', asesor || supervisor || admin || cumplimiento || usuario?.roles.includes('CAJERO') === true)
  const puedeSolicitarCierre = usePuedeFuncion('cuentas.cierre.solicitar', asesor || admin)
  const puedeConsultarTarjetas = usePuedeFuncion('tarjetas.consultar', asesor || supervisor || admin)
  const puedeRetirar = usuario?.roles.includes('CAJERO') ?? false
  const verCierre = mismaAgencia && puedeConsultarCierre && !certificados
  const verCertificados = certificados && mismaAgencia && puedeConsultarCierre
  const verIntereses = lectura && puedeConsultarCuenta && !certificados && cuenta.tipoCuenta === 'Ahorro'
  const [pestana, setPestana] = useState<string>()
  const puedeCambiarEstado = usePuedeFuncion('cuentas.cambiarEstado', supervisor || asesor || cumplimiento)
  const accionEstado = (supervisor || cumplimiento) && cuenta.estado === 'ACTIVA' ? 'bloquear'
    : supervisor && cuenta.estado === 'BLOQUEADA' ? 'desbloquear'
    : asesor && cuenta.estado === 'INACTIVA' ? 'reactivar' : null
  const puedeRetener = mismaAgencia && usuario?.permisos.includes('cta-retencion')
  const puedeCambiar = usePuedeFuncion('cuentas.subproducto', !!usuario?.roles?.includes('ASESOR'))
  const puedeEstadoCuenta = puedeVerEstadoCuenta(usuario?.roles)

  return (
    <>
      {/* Encabezado: las acciones sobre la cuenta (A-03) irían a su derecha */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">
            {certificados ? t("Certificado") : t("Cuenta")} {cuenta.numeroCuenta}
          </h1>
          <EstadoCuentaBadge estado={cuenta.estado} certificado={certificados} />
        </div>
        <div className="flex flex-wrap gap-3">
          {mismaAgencia && puedeCambiarEstado && accionEstado && <CambiarEstadoCuenta key={`${cuenta.idCuenta}-${accionEstado}`} cuenta={cuenta.idCuenta} accion={accionEstado} />}
          {puedeCambiar && mismaAgencia && !['PendienteDeposito', 'Anulada', 'CERRADA'].includes(cuenta.estado) && (
            <CambioSubproductoDialog key={cuenta.idCuenta} idCuenta={cuenta.idCuenta} />
          )}
          {!certificados && cupos.ver && (
            <Button asChild variant="outline" size="lg" className="rounded-lg px-3">
              <Link to={`/cuentas/${cuenta.idCuenta}/cupos`}>
                <Gauge />
                {t("Cupos por canal")}
              </Link>
            </Button>
          )}
          {puedeEstadoCuenta && (
            <Button asChild variant="outline" size="lg" className="rounded-lg px-3">
              <Link
                to="/reportes/CTA-01"
                state={{ codigo: 'CTA-01', filtros: { cuenta: cuenta.idCuenta } }}
              >
                <FileText />
                {t("Estado de cuenta")}
              </Link>
            </Button>
          )}
        </div>
      </header>
      {cuenta.estado === 'PendienteDeposito' && puedeAbrir && usuario?.idAgencia === cuenta.idAgencia && (
        <AnulacionPendiente idCuenta={cuenta.idCuenta} />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="datos-cuenta" className={cardClassName}>
          <h2 id="datos-cuenta" className="text-lg font-semibold text-heading">
            {t("Datos de la cuenta")}
          </h2>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Dato label={t("Número de cuenta")}><NumeroCuenta cuenta={cuenta} /></Dato>
            <Dato label={t("Tipo")}>{certificados ? t("Certificado de aportación") : cuenta.tipoCuenta === "CERTIFICADO_APORTACION" ? t("Certificados de aportación") : t(cuenta.tipoCuenta)}</Dato>
            <Dato label={t("Producto")}>{nombres.producto(cuenta.idProducto)}</Dato>
            <Dato label={t("Agencia")}>{nombres.agencia(cuenta.idAgencia)}</Dato>
            <Dato label={t("Estado")}>
              <EstadoCuentaBadge estado={cuenta.estado} certificado={certificados} />
            </Dato>
            <Dato label={t("Titular")}>{cuenta.nombreTitular ?? t("Cliente {id}", { id: cuenta.idCliente })}</Dato>
            {cuenta.motivoEstado && <Dato label={t("Motivo del estado")}>{cuenta.motivoEstado}</Dato>}
          </dl>
        </section>

        <ResumenSaldos idCuenta={cuenta.idCuenta} cerrada={cuenta.estado === 'CERRADA'} certificado={certificados} />
      </div>
      <Tabs.Root value={pestana ?? (verCertificados ? 'certificados' : 'movimientos')} onValueChange={setPestana} className="flex flex-col gap-4">
        <Tabs.List aria-label={t("Detalle de cuenta")} className="flex flex-wrap gap-2">
          {verCertificados && <Tabs.Trigger value="certificados" className={tabClassName}>{t("Certificados")}</Tabs.Trigger>}
          <Tabs.Trigger value="movimientos" className={tabClassName}>{t("Movimientos")}</Tabs.Trigger>
          {lectura && <Tabs.Trigger value="autorizados" className={tabClassName}>{t("Autorizados")}</Tabs.Trigger>}
          {lectura && <Tabs.Trigger value="historial" className={tabClassName}>{t("Historial")}</Tabs.Trigger>}
          {puedeRetener && <Tabs.Trigger value="retenciones" className={tabClassName}>{t("Retenciones")}</Tabs.Trigger>}
          {verIntereses && <Tabs.Trigger value="intereses" className={tabClassName}>{t("Intereses")}</Tabs.Trigger>}
          {verCierre && <Tabs.Trigger value="cierre" className={tabClassName}>{t("Cierre")}</Tabs.Trigger>}
        </Tabs.List>
        {verCertificados && (
          <Tabs.Content value="certificados">
            <CertificadosCuenta cuenta={cuenta} puedeSolicitar={puedeSolicitarCierre} />
          </Tabs.Content>
        )}
        <Tabs.Content value="movimientos"><MovimientosCuenta idCuenta={cuenta.idCuenta} /></Tabs.Content>
        {puedeRetener && <Tabs.Content value="retenciones"><RetencionesCuenta key={cuenta.idCuenta} idCuenta={cuenta.idCuenta} idCliente={cuenta.idCliente} estadoCuenta={cuenta.estado} puedeGestionarRetencion={admin || supervisor || cumplimiento} cumplimiento={cumplimiento} permisos={usuario?.permisos} /></Tabs.Content>}
        {verIntereses && <Tabs.Content value="intereses"><InteresesCuenta idCuenta={cuenta.idCuenta} agencia={cuenta.idAgencia} /></Tabs.Content>}
        {verCierre && (
          <Tabs.Content value="cierre">
            <CierreCuenta
              idCuenta={cuenta.idCuenta}
              agencia={cuenta.idAgencia}
              cerrada={cuenta.estado === 'CERRADA'}
              puedeSolicitar={puedeSolicitarCierre}
              puedeConsultarTarjetas={puedeConsultarTarjetas}
              puedeRetirar={puedeRetirar}
              verRetenciones={puedeRetener ? () => setPestana('retenciones') : undefined}
              verIntereses={verIntereses ? () => setPestana('intereses') : undefined}
            />
          </Tabs.Content>
        )}
        {lectura && (
          <>
            <Tabs.Content value="autorizados">
              <AutorizadosCuenta idCuenta={cuenta.idCuenta} editable={mismaAgencia && puedeAbrir && !['Anulada', 'CERRADA'].includes(cuenta.estado)} />
            </Tabs.Content>
            <Tabs.Content value="historial"><HistorialCuenta idCuenta={cuenta.idCuenta} /></Tabs.Content>
          </>
        )}
      </Tabs.Root>
      {/* Fuera de las pestañas: el servidor ya acota la bitácora por agencia y ADMIN las ve todas */}
      <PestanaHistorial key={cuenta.idCuenta} tipo="Cuentas.Cuenta" id={cuenta.idCuenta} />
    </>
  )
}

function AutorizadosCuenta({ idCuenta, editable }: { idCuenta: number; editable: boolean }) {
  const t = useTranslate()
  const [cedula, setCedula] = useState('')
  const [documentoBuscado, setDocumentoBuscado] = useState<string>()
  const cliente = useIdCliente(documentoBuscado)
  const [rol, setRol] = useState<RolAutorizado>('Firmante')
  const [porFinalizar, setPorFinalizar] = useState<number | null>(null)
  const cache = useQueryClient()
  const clave = ['cuentas', 'autorizados', idCuenta]
  const autorizados = useAutorizadosCuenta(idCuenta)
  const alta = useMutation({
    mutationFn: (idCliente: number) => agregarAutorizado(idCuenta, idCliente, rol),
    onSuccess: async () => {
      setCedula('')
      setDocumentoBuscado(undefined)
      await cache.invalidateQueries({ queryKey: clave })
    },
  })
  const fin = useMutation({
    mutationFn: (id: number) => finalizarAutorizado(idCuenta, id),
    onSuccess: async () => {
      setPorFinalizar(null)
      await cache.invalidateQueries({ queryKey: clave })
    },
  })
  return (
    <section className={cardClassName} aria-label={t("Autorizados de la cuenta")}>
      {autorizados.isPending ? <Cargando texto={t("Cargando autorizados…")} />
        : autorizados.isError ? <ErrorApi error={autorizados.error} />
          : autorizados.data.length ? <ul className="space-y-2">
            {autorizados.data.map(item => (
              <li key={item.idCuentaAutorizado}>
                {item.rol === 'RepresentanteLegal' ? t("Representante legal") : item.rol === "Firmante" ? t("Firmante") : item.rol === "Tutor" ? t("Tutor") : item.rol} · {item.nombreAutorizado ?? t("Cliente {id}", { id: item.idClienteAutorizado })} {t("· Desde")} {item.fechaInicio}{item.fechaFin && ` ${t("hasta")} ${item.fechaFin}`}
                <span> · {item.vigente ? t("Vigente") : t("Finalizado")}</span>
                {editable && item.vigente && porFinalizar !== item.idCuentaAutorizado && (
                  <Button variant="ghost" onClick={() => setPorFinalizar(item.idCuentaAutorizado)}>{t("Finalizar autorización")}</Button>
                )}
                {editable && item.vigente && porFinalizar === item.idCuentaAutorizado && (
                  <>
                    <Button variant="destructive" disabled={fin.isPending} onClick={() => fin.mutate(item.idCuentaAutorizado)}>{t("Confirmar finalización")}</Button>
                    <Button variant="ghost" disabled={fin.isPending} onClick={() => { setPorFinalizar(null); fin.reset() }}>{t("Cancelar")}</Button>
                  </>
                )}
              </li>
            ))}
          </ul> : <p>{t("No hay autorizados registrados.")}</p>}
      {editable && autorizados.isSuccess && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
          event.preventDefault()
          if (cliente.data != null) alta.mutate(cliente.data)
          else if (documentoBuscado === cedula) void cliente.refetch()
          else setDocumentoBuscado(cedula)
        }}>
          <label className="grid gap-1">
            {t("Cédula o pasaporte del autorizado")}
            <input className="rounded border border-border bg-field p-2" required
              pattern="[A-Za-z0-9]{5,20}" maxLength={20} value={cedula} disabled={alta.isPending}
              onChange={event => {
                setCedula(event.target.value)
                setDocumentoBuscado(undefined)
                alta.reset()
              }} />
          </label>
          <label className="grid gap-1">
            {t("Rol del autorizado")}
            <select className="rounded border border-border bg-field p-2" value={rol} onChange={event => setRol(event.target.value as RolAutorizado)}>
              <option value="Firmante">{t("Firmante")}</option>
              <option value="Tutor">{t("Tutor")}</option>
              <option value="RepresentanteLegal">{t("Representante legal")}</option>
            </select>
          </label>
          <Button type="submit" disabled={!/^[A-Za-z0-9]{5,20}$/.test(cedula) || cliente.isFetching || alta.isPending}>
            {cliente.data == null ? t("Buscar cliente") : t("Agregar autorizado")}
          </Button>
          {cliente.data === null && <Aviso>{t("No se encontró un cliente con ese documento.")}</Aviso>}
          {cliente.isError && <ErrorApi error={cliente.error} />}
          {cliente.data != null && <p role="status">{t("Cliente encontrado. Confirma el rol para agregarlo.")}</p>}
        </form>
      )}
      {alta.isError && <ErrorApi error={alta.error} />}
      {fin.isError && <ErrorApi error={fin.error} />}
    </section>
  )
}

function HistorialCuenta({ idCuenta }: { idCuenta: number }) {
  const localize = useTranslateKnown()
  const language = useLanguage()
  const t = useTranslate()
  const eventos = useQuery({
    queryKey: ['cuentas', 'eventos', idCuenta],
    queryFn: () => consultarEventosCuenta(idCuenta),
  })
  return (
    <section className={cardClassName} aria-label={t("Historial de la cuenta")}>
      {eventos.isPending && <Cargando texto={t("Cargando historial…")} />}
      {eventos.isError && <ErrorApi error={eventos.error} />}
      {eventos.isSuccess && (
        eventos.data.length ? (
          <ul className="space-y-4">
            {eventos.data.map(evento => (
              <li key={evento.idCuentaEvento}>
                <p className="font-medium">
                  {evento.tipoEvento === 'CambioSubproducto' ? t("Cambio de subproducto") : evento.tipoEvento} · {OPCIONES_ESTADO.some(opcion => opcion.value === evento.estadoActual) ? localize(OPCIONES_ESTADO.find(opcion => opcion.value === evento.estadoActual)!.label) : evento.estadoActual}
                </p>
                <time dateTime={evento.fechaEvento}>{formatearFechaConsulta(evento.fechaEvento, language)}</time>
                <p>{evento.detalle}</p>
              </li>
            ))}
          </ul>
        ) : <p>{t("No hay eventos registrados.")}</p>
      )}
    </section>
  )
}

function AnulacionPendiente({ idCuenta }: { idCuenta: number }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const [editar, setEditar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const anulacion = useMutation({
    mutationFn: () => anularApertura(idCuenta, motivo.trim()),
    onSuccess: (cuenta) => {
      cache.setQueryData(['cuentas', 'detalle', idCuenta], cuenta)
      void cache.invalidateQueries({ queryKey: ['cuentas', 'buscar'] })
      void cache.invalidateQueries({ queryKey: ['cuentas', 'eventos', idCuenta] })
    },
  })
  if (!editar) return <Button type="button" variant="outline" className="w-fit" onClick={() => setEditar(true)}>{t("Anular apertura")}</Button>
  return (
    <form className={cardClassName} onSubmit={event => {
      event.preventDefault()
      if (motivo.trim()) anulacion.mutate()
    }}>
      <label className="grid gap-2 font-medium">
        {t("Motivo de anulación")}
        <textarea className="rounded-lg border border-border bg-field p-3" rows={2} maxLength={300} required value={motivo} onChange={event => setMotivo(event.target.value)} />
      </label>
      {anulacion.isError && <ErrorApi error={anulacion.error} />}
      <div className="flex gap-2">
        <Button type="submit" variant="destructive" disabled={!motivo.trim() || anulacion.isPending}>{t("Confirmar anulación")}</Button>
        <Button type="button" variant="ghost" disabled={anulacion.isPending} onClick={() => setEditar(false)}>{t("Cancelar")}</Button>
      </div>
    </form>
  )
}

function Dato({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium text-heading">{children}</dd>
    </div>
  )
}

/** Los saldos salen solo de CTA-04; el disponible se muestra tal como lo calcula el backend */
function ResumenSaldos({ idCuenta, cerrada, certificado }: { idCuenta: number; cerrada: boolean; certificado: boolean }) {
  const language = useLanguage()
  const t = useTranslate()
  const saldo = useSaldoCuenta(idCuenta)
  const consultado = saldo.data ? formatearFechaConsulta(saldo.data.fechaConsulta, language) : null

  return (
    <section aria-labelledby="saldo-cuenta" className={cardClassName}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="saldo-cuenta" className="text-lg font-semibold text-heading">
          {t("Saldo")}
        </h2>
        <Button
          variant="outline"
          size="lg"
          disabled={saldo.isFetching}
          onClick={() => void saldo.refetch()}
          className="rounded-lg px-3"
        >
          <RefreshCw className={cn(saldo.isFetching && 'animate-spin')} />
          {t("Actualizar saldo")}
        </Button>
      </header>

      {cerrada && !certificado && <Aviso>{t("Una cuenta cerrada no tiene saldo disponible.")}</Aviso>}

      {saldo.isPending ? (
        <Cargando texto={t("Consultando el saldo…")} />
      ) : saldo.isError ? (
        <ErrorApi error={saldo.error} />
      ) : (
        <>
          <dl className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-sm text-muted-foreground">{certificado ? t("Saldo del certificado") : t("Saldo contable")}</dt>
              <dd className="font-medium text-heading tabular-nums">{formatearMonto(saldo.data.saldo, language)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-sm text-muted-foreground">{t("Retenido")}</dt>
              <dd className="font-medium text-heading tabular-nums">{formatearMonto(saldo.data.saldoRetenido, language)}</dd>
            </div>
            {!certificado && <div className="flex flex-col gap-1 border-t border-border pt-4">
              <dt className="text-sm text-muted-foreground">{t("Disponible")}</dt>
              <dd className="text-3xl font-bold tracking-tight text-heading tabular-nums">
                {formatearMonto(saldo.data.saldoDisponible, language)}
              </dd>
            </div>}
          </dl>
          {consultado && <p className="text-sm text-muted-foreground">{t("Consultado el")} {consultado}</p>}
        </>
      )}
    </section>
  )
}
