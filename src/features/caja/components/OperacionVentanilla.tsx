import { localizarValidacionCaja, localizarErroresPiezas } from '@/features/caja/lib/localizacion'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { ArrowLeft } from 'lucide-react'
import { useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { Link } from 'react-router'

import { useAuthStore } from '@/features/auth'
import { CuadriculaDenominaciones, erroresPorDenominacion, type Cantidades } from '@/features/boveda'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { SolicitudMonetaria } from '@/features/caja/api/deposito.contract'
import { useDotaciones, useJornadaActual } from '@/features/caja/hooks/useCaja'
import { formatearMonto } from '@/features/caja/lib/formato'
import type { useDenominaciones } from '@/features/catalogos'
import { useTiposIdentidad } from '@/features/clientes'
import { EstadoCuentaBadge, etiquetaTipoCuenta, useBuscarCuentas, useCuenta, type Cuenta } from '@/features/cuenta'
import { Aviso, Button, Cargando, Input, Label } from '@/shared/ui'

/* Piezas comunes de las operaciones de efectivo de la ventanilla: depósito (E7-03) y retiro (E7-04) */

export function Campo({ id, etiqueta, error, children }: { id: string; etiqueta: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

export function SelectCampo(props: ComponentProps<'select'>) {
  return (
    <select
      className="h-10 w-full rounded-lg border border-border bg-field px-3 text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-destructive"
      {...props}
    />
  )
}

export function TiposDocumento() {
  const t = useTranslate()
  const catalogo = useTiposIdentidad()
  if (catalogo.isPending) return <option value="">{t("Cargando tipos de documento…")}</option>
  return (
    <>
      <option value="">{catalogo.isError ? t("No se pudo cargar el catálogo") : t("Selecciona un tipo")}</option>
      {catalogo.data?.filter(({ activo, vigente }) => activo && vigente !== false).map(({ codigo, nombre }) => (
        <option key={codigo} value={codigo}>{nombre}</option>
      ))}
    </>
  )
}

interface CamposDocumentoProps {
  id: string
  etiquetaTipo: string
  tipo: UseFormRegisterReturn
  numero: UseFormRegisterReturn
  errorTipo?: string
  errorNumero?: string
}

/** Tipo y número del documento de identidad de quien hace la operación */
export function CamposDocumento({ id, etiquetaTipo, tipo, numero, errorTipo, errorNumero }: CamposDocumentoProps) {
  const t = useTranslate()
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo id={`${id}-tipo`} etiqueta={etiquetaTipo} error={errorTipo}>
        <SelectCampo id={`${id}-tipo`} aria-invalid={!!errorTipo} aria-describedby={errorTipo ? `${id}-tipo-error` : undefined} {...tipo}>
          <TiposDocumento />
        </SelectCampo>
      </Campo>
      <Campo id={`${id}-documento`} etiqueta={t("Número de documento")} error={errorNumero}>
        <Input
          id={`${id}-documento`}
          autoComplete="off"
          maxLength={20}
          aria-invalid={!!errorNumero}
          aria-describedby={errorNumero ? `${id}-documento-error` : undefined}
          {...numero}
        />
      </Campo>
    </div>
  )
}

interface SeccionDesgloseProps {
  id: string
  /** El reverso (E7-08) dice si las piezas se entregan o se reciben */
  titulo?: string
  catalogo: ReturnType<typeof useDenominaciones>
  cantidades: Cantidades
  total: number
  registrar: (idDenominacion: number) => UseFormRegisterReturn
  /** `errors.cantidades` del formulario: un mensaje general y uno por denominación */
  errores: (object & { message?: unknown }) | undefined
}

export function SeccionDesglose({ id, titulo, catalogo, cantidades, total, registrar, errores }: SeccionDesgloseProps) {
  const language = useLanguage()
  const t = useTranslate()
  const errorGeneral = errores?.message
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-lg font-semibold text-heading">{titulo ?? t('Desglose de efectivo')}</h2>
        <p className="text-sm text-muted-foreground">{t("Total")} <strong className="text-heading tabular-nums">{formatearMonto(total, language)}</strong></p>
      </div>
      {catalogo.isPending && <Cargando texto={t("Cargando denominaciones…")} />}
      {catalogo.isError && (
        <Aviso tono="error">
          {t("No pudimos cargar las denominaciones.")}
          <Button type="button" variant="outline" size="sm" className="w-fit" disabled={catalogo.isFetching} onClick={() => void catalogo.refetch()}>{t("Reintentar")}</Button>
        </Aviso>
      )}
      {catalogo.isSuccess && catalogo.data.length === 0 && <Aviso>{t("No hay denominaciones disponibles.")}</Aviso>}
      {catalogo.isSuccess && (
        <CuadriculaDenominaciones
          denominaciones={catalogo.data}
          cantidades={cantidades}
          registrar={id => ({ ...registrar(id), formatoNumerico: 'entero' as const })}
          errores={localizarErroresPiezas(erroresPorDenominacion(errores), language)}
        />
      )}
      {typeof errorGeneral === 'string' && <Aviso tono="error">{localizarValidacionCaja(errorGeneral, language)}</Aviso>}
    </section>
  )
}

interface BusquedaCuentaProps {
  id: string
  titulo: string
  /** Avisos sobre la cuenta encontrada, dentro de la tarjeta de búsqueda */
  avisos?: (cuenta: Cuenta) => ReactNode
  /** Lo que sigue a la búsqueda cuando ya hay una cuenta */
  children: (cuenta: Cuenta) => ReactNode
}

/** Busca la cuenta por su número exacto en toda la cooperativa */
export function BusquedaCuenta({ id, titulo, avisos, children }: BusquedaCuentaProps) {
  const language = useLanguage()
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const [numero, setNumero] = useState('')
  const [filtro, setFiltro] = useState('')
  const agenciaActiva = useAuthStore((state) => state.user?.idAgencia)
  const busqueda = useBuscarCuentas({ numeroCuenta: filtro, pageSize: '2' }, !!filtro)
  const resumen = busqueda.data?.items.length === 1 ? busqueda.data.items[0] : undefined
  const esLocal = resumen !== undefined && resumen.idAgencia === agenciaActiva
  // CTA-03 está limitado por agencia; CTA-02 ya entrega los datos para operar entre agencias.
  const detalle = useCuenta(esLocal ? resumen.idCuenta : null)
  const cuenta = filtro ? (esLocal ? detalle.data : resumen) : undefined

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const nuevoFiltro = numero.trim()
    if (!nuevoFiltro) return
    if (nuevoFiltro === filtro) {
      if (detalle.isError) void detalle.refetch()
      else void busqueda.refetch()
    } else {
      setFiltro(nuevoFiltro)
    }
  }

  return (
    <div className="grid gap-5">
      <section aria-labelledby={`${id}-cuenta`} className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 id={`${id}-cuenta`} className="text-lg font-semibold text-heading">{titulo}</h2>
        <form className="flex flex-wrap items-end gap-3" onSubmit={buscar}>
          <div className="grid min-w-0 flex-1 gap-2 sm:max-w-sm">
            <Label htmlFor={`${id}-numero-cuenta`}>{t("Número de cuenta")}</Label>
            <Input
              id={`${id}-numero-cuenta`}
              autoComplete="off"
              maxLength={20}
              value={numero}
              onChange={(evento) => { setNumero(evento.target.value); setFiltro('') }}
            />
          </div>
          <Button type="submit" size="lg" disabled={!numero.trim() || busqueda.isFetching || detalle.isFetching}>{t("Buscar cuenta")}</Button>
        </form>
        {filtro && (busqueda.isFetching || detalle.isFetching) && <Cargando texto={t("Buscando la cuenta…")} />}
        {filtro && busqueda.isError && <ErrorApi error={busqueda.error} mensaje={mensajeErrorCaja(busqueda.error, 'buscar la cuenta', false, language)} />}
        {filtro && esLocal && detalle.isError && <ErrorApi error={detalle.error} mensaje={mensajeErrorCaja(detalle.error, 'consultar la cuenta', false, language)} />}
        {filtro && busqueda.isSuccess && busqueda.data.items.length === 0 && <Aviso>{t("No se encontró una cuenta con ese número.")}</Aviso>}
        {filtro && busqueda.isSuccess && busqueda.data.items.length > 1 && <Aviso tono="error">{t("Hay más de una coincidencia. Verifica el número de cuenta.")}</Aviso>}
        {cuenta && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-3">
            <div>
              {cuenta.nombreTitular && <p className="font-semibold text-heading">{cuenta.nombreTitular}</p>}
              <p className="text-sm text-muted-foreground">{cuenta.numeroCuenta} · {traducir(etiquetaTipoCuenta(cuenta.tipoCuenta))} {t("· Agencia")} {cuenta.idAgencia}</p>
            </div>
            <EstadoCuentaBadge estado={cuenta.estado} />
          </div>
        )}
        {cuenta && avisos?.(cuenta)}
      </section>
      {cuenta && children(cuenta)}
    </div>
  )
}

const ESTADOS_FINALES = new Set<SolicitudMonetaria['estado']>(['Rechazada', 'Cancelada', 'Fallida'])

const solicitudFinalizada = (solicitud: SolicitudMonetaria | undefined) => !!solicitud && ESTADOS_FINALES.has(solicitud.estado)

interface CierreConfirmacionProps {
  /** «depósito», «retiro», «aporte»… */
  operacion: string
  articulo?: 'el' | 'la'
  solicitud?: SolicitudMonetaria
  envioIncierto: boolean
  pendiente: boolean
  /** Falta completar algo antes del primer envío, como las series de billetes (CAJ-10) */
  incompleto?: boolean
  error: string | null
  alEditar: () => void
  alNuevo: () => void
  alConfirmar: () => void
}

/** Estado de la solicitud de aprobación, error del envío y acciones de la confirmación */
export function CierreConfirmacion({
  operacion, articulo = 'el', solicitud, envioIncierto, pendiente, incompleto = false, error, alEditar, alNuevo, alConfirmar,
}: CierreConfirmacionProps) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const finalizada = solicitudFinalizada(solicitud)
  const nombreOperacion = operacion === 'depósito' ? t('depósito') : operacion === 'retiro' ? t('retiro') : operacion === 'aporte' ? t('aporte') : operacion === 'transferencia' ? t('transferencia') : operacion === 'pago de redención' ? t('pago de redención') : operacion
  const nuevo = articulo === 'la' ? t('Nueva {operacion}', { operacion: nombreOperacion }) : t('Nuevo {operacion}', { operacion: nombreOperacion })
  return (
    <>
      {solicitud && (
        <Aviso tono={finalizada ? 'error' : 'info'}>
          {t("Solicitud #")}{solicitud.idSolicitud} · {traducir(solicitud.estado)}
          {!finalizada && <span>{t(articulo === 'la' ? 'Consulta la aprobación para recuperar el comprobante cuando se ejecute la {operacion}.' : 'Consulta la aprobación para recuperar el comprobante cuando se ejecute el {operacion}.', { operacion: nombreOperacion })}</span>}
          {solicitud.comentario && <span>{solicitud.comentario}</span>}
        </Aviso>
      )}
      {error && <Aviso tono="error">{error}</Aviso>}
      <div className="flex flex-wrap justify-end gap-3">
        {!solicitud && !envioIncierto && <Button variant="outline" disabled={pendiente} onClick={alEditar}>{t("Volver a editar")}</Button>}
        {finalizada ? (
          <Button onClick={alNuevo}>{nuevo.charAt(0).toUpperCase() + nuevo.slice(1)}</Button>
        ) : (
          <Button disabled={pendiente || incompleto} onClick={alConfirmar}>
            {pendiente ? t('Procesando…') : solicitud ? t('Consultar aprobación') : envioIncierto ? t('Reintentar envío') : t('Confirmar {operacion}', { operacion: nombreOperacion })}
          </Button>
        )}
      </div>
    </>
  )
}

interface PaginaVentanillaProps {
  titulo: string
  /** Aviso cuando el cajero no tiene jornada abierta */
  sinJornada: string
  children: (idJornada: number) => ReactNode
}

/** Sin efectivo recibido de la bóveda la jornada no opera: se guía al cajero a pedir la dotación inicial. */
function AvisoDotacionInicial({ idJornada }: { idJornada: number }) {
  const t = useTranslate()
  const dotaciones = useDotaciones(idJornada)
  if (!dotaciones.isSuccess || dotaciones.data.length > 0) return null
  return (
    <Aviso tono="info">
      {t("Solicita primero la dotación inicial en")} <Link to="/caja" className="font-medium underline">{t("Mi ventanilla")}</Link>{t(": la jornada no opera hasta recibir ese efectivo.")}
    </Aviso>
  )
}

/** Encabezado y jornada abierta del cajero; el flujo se reinicia si cambia la jornada */
export function PaginaVentanilla({ titulo, sinJornada, children }: PaginaVentanillaProps) {
  const language = useLanguage()
  const t = useTranslate()
  const agencia = useAuthStore(s => s.user?.idAgencia)
  const jornada = useJornadaActual(true)
  const abierta = jornada.data?.estado === 'ABIERTA' && jornada.data.idAgencia === agencia ? jornada.data : null

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Button asChild variant="ghost" size="lg" className="-ml-2.5 w-fit text-muted-foreground">
        <Link to="/caja"><ArrowLeft aria-hidden /> {t("Mi ventanilla")}</Link>
      </Button>
      <h1 className="text-3xl font-bold tracking-tight text-heading sm:text-[40px]">{titulo}</h1>
      {jornada.isPending && <Cargando texto={t("Buscando tu jornada…")} />}
      {jornada.data === undefined && jornada.isError && (
        <Aviso tono="error">
          {mensajeErrorCaja(jornada.error, 'consultar tu jornada de caja', false, language)}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => void jornada.refetch()}>{t("Reintentar")}</Button>
        </Aviso>
      )}
      {jornada.data !== undefined && !abierta && <Aviso>{sinJornada}</Aviso>}
      {abierta && <AvisoDotacionInicial idJornada={abierta.idJornadaCaja} />}
      {abierta && <div key={abierta.idJornadaCaja} className="contents">{children(abierta.idJornadaCaja)}</div>}
    </div>
  )
}
