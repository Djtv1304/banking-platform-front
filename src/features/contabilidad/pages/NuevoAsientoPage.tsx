import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'

import { obtenerContextoAgencias } from '@/features/auth'
import { useAgencias } from '@/features/catalogos'
import type { AsientoDetalle } from '@/features/contabilidad/api/asientos.contract'
import {
  CONCEPTO_ASIENTO_MAXIMO,
  DOCUMENTO_NUMERO_MAXIMO,
  DOCUMENTO_TIPO_MAXIMO,
} from '@/features/contabilidad/api/asientos.contract'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { GrillaAsiento } from '@/features/contabilidad/components/GrillaAsiento'
import { useAsiento } from '@/features/contabilidad/hooks/useAsientos'
import { useEnviarAsiento, useGuardarAsiento } from '@/features/contabilidad/hooks/useAsientoManual'
import { useGrillaAsiento } from '@/features/contabilidad/hooks/useGrillaAsiento'
import { useTiposAsiento } from '@/features/contabilidad/hooks/useTiposConceptos'
import { tipoDeBorrador, tipoDeConsulta, type TipoAsientoManual } from '@/features/contabilidad/lib/apertura'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import {
  cuerpoAsiento,
  detalleErroresAsiento,
  errorAgencia,
  errorConcepto,
  errorDocumento,
  esBorrador,
  idDeRuta,
  mensajeErrorAsientoManual,
} from '@/features/contabilidad/lib/asiento-manual'
import { etiquetaAgencia, etiquetaEstadoAsiento, mensajeErrorAsientos } from '@/features/contabilidad/lib/asientos'
import { indiceDeCuentas, lineasDeAsiento, lineasParaBorrador, lineasParaEnviar } from '@/features/contabilidad/lib/grilla-asiento'
import { mensajeErrorPlanCuentas } from '@/features/contabilidad/lib/mensajes'
import { toApiError, type ApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, Input, Label, Textarea } from '@/shared/ui'

const tarjeta = 'rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-8'

/** E4-04 · Registrar (o seguir editando) un asiento manual y enviarlo a aprobación */
export function NuevoAsientoPage() {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const { idAsiento: parametro } = useParams()
  const id = idDeRuta(parametro)
  const plan = usePlanCuentas()
  const asiento = useAsiento(id ?? null)
  // E4-08: el borrador sólo trae idTipoAsiento; sin el catálogo no se sabe si es de apertura
  const tipos = useTiposAsiento(typeof id === 'number')
  const [consulta] = useSearchParams()
  const enviado = enviadoDeNavegacion(useLocation().state)

  const contenido = (() => {
    if (id === undefined) return <Aviso tono="error">{t("El enlace del asiento no es válido.")}</Aviso>
    // Antes que el aviso de «sólo borradores»: tras enviar, el asiento recargado ya no es borrador
    if (enviado) return <AsientoEnviado pendiente={enviado.pendiente} />
    if (plan.isError) return <Aviso tono="error">{mensajeErrorPlanCuentas(toApiError(plan.error), 'consulta')}</Aviso>
    if (id !== null && asiento.isError) return <Aviso tono="error">{mensajeErrorAsientos(toApiError(asiento.error), traducir)}</Aviso>
    if (id !== null && tipos.isError) return <Aviso tono="error">{toApiError(tipos.error).message}</Aviso>
    if (plan.isPending || (id !== null && (asiento.isPending || tipos.isPending))) return <Cargando texto={t("Preparando el asiento…")} />
    if (asiento.data && !esBorrador(asiento.data.estado)) {
      return (
        <Aviso>{t("Sólo se editan los borradores. El asiento")} {asiento.data.numeroAsiento} está «{etiquetaEstadoAsiento(asiento.data.estado)}».
        </Aviso>
      )
    }
    const tipoInicial = id === null || !asiento.data
      ? tipoDeConsulta(consulta.get('tipo'))
      : tipoDeBorrador(asiento.data.idTipoAsiento, tipos.data ?? [])
    return (
      <FormularioAsiento
        key={id ?? 'nuevo'}
        plan={plan.data}
        asiento={id === null ? undefined : asiento.data}
        tipoInicial={tipoInicial}
      />
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link to="/contabilidad/asientos" className="w-fit text-sm font-medium text-muted-foreground underline-offset-4 hover:underline">{t("← Asientos contables")}
        </Link>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">
          {enviado ? t('Asiento manual') : id ? t('Editar borrador de asiento') : t('Nuevo asiento manual')}
        </h1>
        <p className="text-base text-muted-foreground">{t("Registra las líneas, revisa que el debe y el haber cuadren y envíalo a aprobación. Otra persona lo aprueba en Aprobaciones; mientras tanto no afecta los saldos.")}
        </p>
      </header>
      {contenido}
    </div>
  )
}

const OPCIONES_TIPO: readonly { valor: TipoAsientoManual; etiqueta: string }[] = [
  { valor: 'MANUAL', etiqueta: 'Manual' },
  { valor: 'APERTURA', etiqueta: 'Apertura' },
]

type Resultado = { tipo: 'guardado' } | { tipo: 'error'; error: ApiError }

/**
 * El envío se anuncia en el estado de la navegación y no en el del formulario: al enviar, el asiento
 * recargado deja de ser borrador (el padre cambia de vista) y, desde «nuevo», la ruta cambia de `key`.
 */
function guardadoDeNavegacion(estado: unknown): boolean {
  return typeof estado === 'object' && estado !== null && 'guardado' in estado && (estado as { guardado: unknown }).guardado === true
}

function enviadoDeNavegacion(estado: unknown): { pendiente: boolean } | null {
  if (typeof estado !== 'object' || estado === null || !('enviado' in estado)) return null
  const { enviado } = estado as { enviado: unknown }
  if (typeof enviado !== 'object' || enviado === null || !('pendiente' in enviado)) return null
  return { pendiente: (enviado as { pendiente: unknown }).pendiente === true }
}

function AsientoEnviado({ pendiente }: { pendiente: boolean }) {
  const t = useTranslate()
  return (
    <section className={cn(tarjeta, 'flex flex-col gap-4')} aria-labelledby="asiento-enviado">
      <h2 id="asiento-enviado" className="text-xl font-semibold text-heading">
        {pendiente ? t('Asiento enviado a aprobación') : t('Asiento registrado')}
      </h2>
      <p className="text-muted-foreground">
        {pendiente
          ? t('Queda pendiente hasta que otra persona lo apruebe en Aprobaciones. Al aprobarlo se contabiliza con su número, quién lo registró y quién lo aprobó.')
          : t('El servidor lo registró sin pasar por aprobación.')}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild><Link to="/aprobaciones">{t("Ver aprobaciones")}</Link></Button>
        <Button asChild variant="outline"><Link to="/contabilidad/asientos">{t("Volver a asientos")}</Link></Button>
      </div>
    </section>
  )
}

function FormularioAsiento({ plan, asiento, tipoInicial }: { plan: CuentaContable[]; asiento?: AsientoDetalle; tipoInicial: TipoAsientoManual }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const navigate = useNavigate()
  // Al guardar desde «nuevo» la ruta cambia y el formulario se monta de nuevo: el aviso llega por la navegación
  const guardadoAlNavegar = guardadoDeNavegacion(useLocation().state)
  const [iniciales] = useState(() => (asiento ? lineasDeAsiento(asiento.detalle, indiceDeCuentas(plan)) : undefined))
  const grilla = useGrillaAsiento(plan, iniciales)
  const [idAsiento, setIdAsiento] = useState<number | null>(asiento?.idAsientoContable ?? null)
  const [tipo, setTipo] = useState<TipoAsientoManual>(tipoInicial)
  const [concepto, setConcepto] = useState(asiento?.concepto ?? '')
  const [agenciaElegida, setAgenciaElegida] = useState(asiento?.idAgencia ?? '')
  const [documento, setDocumento] = useState({
    tipo: asiento?.documentoSoporte?.tipo ?? '',
    numero: asiento?.documentoSoporte?.numero ?? '',
  })
  const [intentado, setIntentado] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(() => (guardadoAlNavegar ? { tipo: 'guardado' } : null))
  const guardar = useGuardarAsiento()
  const enviar = useEnviarAsiento()

  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const agencias = useAgencias()
  const libre = !!contexto.data?.alcanceGlobal || !!contexto.data?.accesoTodasAgencias
  const opcionesAgencia = useMemo(() => {
    const permitidas = new Set(contexto.data?.agenciasPermitidas.map(a => a.idAgencia))
    return agencias.data.filter(a => libre || permitidas.has(a.idAgencia))
  }, [agencias.data, contexto.data, libre])
  const idAgencia = agenciaElegida || contexto.data?.idAgencia || ''

  const fallaConcepto = errorConcepto(concepto)
  const fallaAgencia = errorAgencia(idAgencia)
  const fallaDocumento = errorDocumento(documento)
  const ocupado = guardar.isPending || enviar.isPending
  const motivoNoEnviar = fallaConcepto ?? fallaAgencia ?? fallaDocumento ?? grilla.resumen.motivoNoEnviar
  const puedeEnviar = !motivoNoEnviar && !ocupado

  const guardarBorrador = async (lineas: NonNullable<ReturnType<typeof lineasParaBorrador>>, navegar = true) => {
    const id = await guardar.mutateAsync({ idAsiento, asiento: cuerpoAsiento(concepto, idAgencia, lineas, documento, tipo) })
    if (idAsiento === null) {
      setIdAsiento(id)
      if (!navegar) return id
      void navigate(`/contabilidad/asientos/${id}/editar`, { replace: true, state: { guardado: true } })
    }
    return id
  }

  const alGuardar = async () => {
    setIntentado(true)
    const lineas = lineasParaBorrador(grilla.lineas, grilla.indice)
    if (fallaConcepto || fallaAgencia || fallaDocumento || !lineas) return
    try {
      await guardarBorrador(lineas)
      setResultado({ tipo: 'guardado' })
    } catch (error) {
      setResultado({ tipo: 'error', error: toApiError(error) })
    }
  }

  const alEnviar = async () => {
    setIntentado(true)
    const lineas = lineasParaEnviar(grilla.lineas, grilla.indice)
    if (!puedeEnviar || !lineas) return
    try {
      // Sin navegar entre guardar y enviar: desde «nuevo» eso desmontaría el formulario a mitad del envío
      const id = await guardarBorrador(lineas, false)
      const { pendiente } = await enviar.mutateAsync(id)
      void navigate(`/contabilidad/asientos/${id}/editar`, { replace: true, state: { enviado: { pendiente } } })
    } catch (error) {
      setResultado({ tipo: 'error', error: toApiError(error) })
    }
  }

  const idConcepto = 'asiento-concepto'
  const idAgenciaCampo = 'asiento-agencia'
  const verConcepto = intentado && fallaConcepto
  const verAgencia = intentado && fallaAgencia
  const verDocumento = intentado && fallaDocumento

  return (
    <form className="flex flex-col gap-6" noValidate onSubmit={event => event.preventDefault()} aria-label={t("Asiento manual")}>
      <section className={cn(tarjeta, 'grid gap-5 md:grid-cols-[2fr_1fr]')} aria-label={t("Datos del asiento")}>
        <div className="flex flex-col gap-2">
          <Label htmlFor={idConcepto} className="text-sm font-semibold text-heading">{t("Concepto")}</Label>
          <Textarea
            id={idConcepto}
            value={concepto}
            maxLength={CONCEPTO_ASIENTO_MAXIMO}
            rows={2}
            disabled={ocupado}
            aria-required
            aria-invalid={verConcepto ? true : undefined}
            aria-describedby={verConcepto ? `${idConcepto}-error` : `${idConcepto}-ayuda`}
            className="rounded-xl border-border bg-field text-base md:text-base dark:bg-field"
            onChange={event => setConcepto(event.target.value)}
          />
          {verConcepto ? (
            <p id={`${idConcepto}-error`} className="text-sm text-destructive">{fallaConcepto && traducir(fallaConcepto)}</p>
          ) : (
            <p id={`${idConcepto}-ayuda`} className="text-xs text-muted-foreground">{t("Por qué se registra el asiento.")} {concepto.trim().length}/{CONCEPTO_ASIENTO_MAXIMO}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={idAgenciaCampo} className="text-sm font-semibold text-heading">{t("Agencia")}</Label>
          <select
            id={idAgenciaCampo}
            value={idAgencia}
            disabled={ocupado || (!libre && opcionesAgencia.length <= 1)}
            aria-required
            aria-invalid={verAgencia ? true : undefined}
            aria-describedby={verAgencia ? `${idAgenciaCampo}-error` : `${idAgenciaCampo}-ayuda`}
            className="h-11 w-full rounded-xl border border-border bg-field px-3 text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-70 dark:scheme-dark"
            onChange={event => setAgenciaElegida(event.target.value)}
          >
            <option value="">{t("Elige la agencia")}</option>
            {opcionesAgencia.map(agencia => (
              <option key={agencia.idAgencia} value={agencia.idAgencia}>{etiquetaAgencia(agencia)}</option>
            ))}
          </select>
          {verAgencia ? (
            <p id={`${idAgenciaCampo}-error`} className="text-sm text-destructive">{fallaAgencia && traducir(fallaAgencia)}</p>
          ) : (
            <p id={`${idAgenciaCampo}-ayuda`} className="text-xs text-muted-foreground">{t("La fecha la pone el sistema: la fecha contable vigente.")}
            </p>
          )}
        </div>
        <fieldset className="flex flex-col gap-2 md:col-span-2" aria-describedby={tipo === 'APERTURA' ? 'asiento-tipo-ayuda' : undefined}>
          <legend className="mb-2 text-sm font-semibold text-heading">{t("Tipo de asiento")}</legend>
          <div className="flex flex-wrap gap-3">
            {OPCIONES_TIPO.map(opcion => (
              <label
                key={opcion.valor}
                className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-field px-4 text-base has-checked:border-primary has-checked:ring-3 has-checked:ring-primary/20 has-disabled:cursor-not-allowed has-disabled:opacity-70"
              >
                <input
                  type="radio"
                  name="asiento-tipo"
                  value={opcion.valor}
                  checked={tipo === opcion.valor}
                  disabled={ocupado}
                  className="size-4 accent-primary"
                  onChange={() => setTipo(opcion.valor)}
                />
                {traducir(opcion.etiqueta)}
              </label>
            ))}
          </div>
          {tipo === 'APERTURA' && (
            <p id="asiento-tipo-ayuda" className="text-xs text-muted-foreground">{t("Registra los saldos iniciales de la cooperativa.")}</p>
          )}
        </fieldset>
        <fieldset
          className="flex flex-col gap-2 md:col-span-2"
          aria-describedby={verDocumento ? 'asiento-documento-error' : undefined}
        >
          <legend className="mb-2 text-sm font-semibold text-heading">{t("Documento de soporte")} <span className="font-normal text-muted-foreground">{t("(opcional)")}</span>
          </legend>
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
            <Input
              id="asiento-documento-tipo"
              value={documento.tipo}
              maxLength={DOCUMENTO_TIPO_MAXIMO}
              autoComplete="off"
              placeholder={t("Tipo, p. ej. Factura")}
              aria-label={t("Tipo de documento")}
              aria-invalid={verDocumento && !documento.tipo.trim() ? true : undefined}
              disabled={ocupado}
              className="h-11 rounded-xl border-border bg-field text-base md:text-base dark:bg-field"
              onChange={event => setDocumento(d => ({ ...d, tipo: event.target.value }))}
            />
            <Input
              id="asiento-documento-numero"
              value={documento.numero}
              maxLength={DOCUMENTO_NUMERO_MAXIMO}
              autoComplete="off"
              placeholder={t("Número, p. ej. 001-001-000012345")}
              aria-label={t("Número del documento")}
              aria-invalid={verDocumento && !documento.numero.trim() ? true : undefined}
              disabled={ocupado}
              className="h-11 rounded-xl border-border bg-field text-base md:text-base dark:bg-field"
              onChange={event => setDocumento(d => ({ ...d, numero: event.target.value }))}
            />
          </div>
          {verDocumento && <p id="asiento-documento-error" className="text-sm text-destructive">{fallaDocumento && traducir(fallaDocumento)}</p>}
        </fieldset>
      </section>

      <section className={tarjeta} aria-labelledby="asiento-lineas">
        <h2 id="asiento-lineas" className="mb-4 text-xl font-semibold text-heading">{t("Líneas")}</h2>
        <GrillaAsiento id="asiento" grilla={grilla} mostrarErrores={intentado} deshabilitada={ocupado} />
      </section>

      {resultado?.tipo === 'guardado' && <Aviso>{t("Borrador guardado. Puedes seguir editándolo o enviarlo a aprobación.")}</Aviso>}
      {resultado?.tipo === 'error' && (
        <Aviso tono="error">
          <span>{mensajeErrorAsientoManual(resultado.error, 'guardar', traducir)}</span>
          {detalleErroresAsiento(resultado.error, traducir).length > 0 && (
            <ul className="list-disc pl-5">
              {detalleErroresAsiento(resultado.error, traducir).map(texto => <li key={texto}>{texto}</li>)}
            </ul>
          )}
        </Aviso>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        {motivoNoEnviar && (
          <p id="asiento-motivo" className="text-sm text-muted-foreground sm:mr-auto">{traducir(motivoNoEnviar)}</p>
        )}
        <Button type="button" variant="outline" onClick={() => void alGuardar()} disabled={ocupado}>
          {guardar.isPending && !enviar.isPending ? t('Guardando…') : t('Guardar borrador')}
        </Button>
        <Button
          type="button"
          onClick={() => void alEnviar()}
          disabled={!puedeEnviar}
          aria-describedby={motivoNoEnviar ? 'asiento-motivo' : undefined}
        >
          {enviar.isPending ? t('Enviando…') : t('Enviar a aprobación')}
        </Button>
      </div>
    </form>
  )
}
