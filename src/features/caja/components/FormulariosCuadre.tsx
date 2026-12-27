import { localizarValidacionCaja, localizarErroresPiezas } from '@/features/caja/lib/localizacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { useEffect, useRef } from 'react'
import { useForm, useWatch, type UseFormRegisterReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Calculator, LoaderCircle, Send, Undo2 } from 'lucide-react'

import { Aviso, Button, Textarea } from '@/shared/ui'
import { useDenominaciones } from '@/features/catalogos'
import { armarDesglose, claveDenominacion, CuadriculaDenominaciones, erroresPorDenominacion, totalDesglose, type Cantidades } from '@/features/boveda'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { Cuadre, Jornada, SolicitarDevolucion } from '@/features/caja/api/caja.contract'
import { Campo, SelectorBoveda, SelectorSupervisor } from '@/features/caja/components/Campos'
import { useAutorizadoresDotacion, useBovedasAgencia, useRegistrarConteo, useSolicitarDevolucion } from '@/features/caja/hooks/useCaja'
import {
  conteoFormSchema,
  devolucionFormSchema,
  guardarConteo,
  leerConteoGuardado,
  OBSERVACION_CUADRE_MAXIMA,
  type ConteoForm,
  type DevolucionForm,
} from '@/features/caja/lib/cuadre'
import { claveParaEnvio } from '@/features/caja/lib/dotacion'
import { formatearMonto } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR = 'No pudimos confirmar si se guardó. Revisa la hoja de cuadre: ya se actualizó con lo que registró el sistema.'

const SIN_CONFIRMAR_SOLICITUD = 'No pudimos confirmar si la solicitud se envió. Vuelve a enviarla: si ya llegó, no se duplica.'

/** Cuadrícula de piezas con su total, común al conteo y a la devolución */
function Piezas({
  id,
  titulo,
  cantidades,
  registrar,
  errores,
  deshabilitado,
}: {
  id: string
  titulo: string
  cantidades: Cantidades
  registrar: (idDenominacion: number) => UseFormRegisterReturn
  errores: object | undefined
  deshabilitado: boolean
}) {
  const language = useLanguage()
  const t = useTranslate()
  const catalogo = useDenominaciones()
  const valores = new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor]))
  const total = totalDesglose(armarDesglose(cantidades), valores)
  const general = (errores as { message?: string } | undefined)?.message
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <header className="flex items-baseline justify-between gap-3">
        <h3 id={id} className="text-[15px] font-semibold text-heading">
          {titulo}
        </h3>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("Total")} <span className="ml-1 text-lg font-bold text-heading tabular-nums">{formatearMonto(total, language)}</span>
        </p>
      </header>
      {catalogo.isError ? (
        <Aviso tono="error">{t("No pudimos cargar las denominaciones. Recarga la página.")}</Aviso>
      ) : (
        <CuadriculaDenominaciones
          denominaciones={catalogo.data}
          cantidades={cantidades}
          registrar={id => ({ ...registrar(id), formatoNumerico: 'entero' as const })}
          errores={localizarErroresPiezas(erroresPorDenominacion(errores), language)}
          deshabilitado={deshabilitado}
        />
      )}
      {general && <p className="text-sm text-destructive">{localizarValidacionCaja(general, language)}</p>}
    </section>
  )
}

/** CAJ-16 · El cajero cuenta lo que tiene en la ventanilla; el borrador se guarda en la pestaña */
export function FormularioConteo({ jornada, cuadre, onCancelar }: { jornada: Jornada; cuadre: Cuadre; onCancelar?: () => void }) {
  const language = useLanguage()
  const t = useTranslate()
  const idJornada = jornada.idJornadaCaja
  const conteo = useRegistrarConteo(idJornada)
  const catalogo = useDenominaciones()
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ConteoForm, unknown, { cantidades: Cantidades; observaciones?: string }>({
    resolver: zodResolver(conteoFormSchema),
    defaultValues: { cantidades: leerConteoGuardado(idJornada), observaciones: cuadre.observaciones ?? '' },
  })
  const vistas = useWatch({ control, name: 'cantidades' })
  const cantidades = vistas ?? {}
  const pendiente = conteo.isPending

  useEffect(() => {
    if (vistas) guardarConteo(idJornada, vistas)
  }, [idJornada, vistas])

  const registrar = async ({ cantidades: piezas, observaciones }: { cantidades: Cantidades; observaciones?: string }) => {
    const valores = new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor]))
    const desglose = armarDesglose(piezas)
    const saldoFinalFisico = Math.round(totalDesglose(desglose, valores) * 100) / 100
    try {
      await conteo.mutateAsync({ conteo: { saldoFinalFisico, ...(observaciones ? { observaciones } : {}) }, desglose })
      onCancelar?.()
    } catch {
      // El error se muestra abajo
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(registrar)(event)} noValidate aria-busy={pendiente} className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        {t("Cuenta los billetes y monedas que tienes en la ventanilla. Si no te queda efectivo, registra el conteo en cero.")}
      </p>
      <Piezas
        id="cuadre-conteo"
        titulo={t("Efectivo contado")}
        cantidades={cantidades}
        registrar={(id) => register(`cantidades.${claveDenominacion(id)}`)}
        errores={errors.cantidades}
        deshabilitado={pendiente}
      />
      <Campo id="cuadre-observaciones" label={t("Observaciones (opcional)")} error={localizarValidacionCaja(errors.observaciones?.message, language)}>
        <Textarea
          id="cuadre-observaciones"
          rows={2}
          maxLength={OBSERVACION_CUADRE_MAXIMA}
          disabled={pendiente}
          aria-invalid={!!errors.observaciones}
          {...register('observaciones')}
        />
      </Campo>
      {conteo.isError && <ErrorApi error={conteo.error} mensaje={mensajeErrorCaja(conteo.error, 'registrar el conteo', SIN_CONFIRMAR, language)} />}
      <div className="flex flex-wrap justify-end gap-3">
        {onCancelar && (
          <Button type="button" variant="outline" disabled={pendiente} onClick={onCancelar} className="min-h-11 rounded-xl px-6">
            {t("Cancelar")}
          </Button>
        )}
        <Button type="submit" disabled={pendiente} className="min-h-11 rounded-xl px-6 font-semibold">
          {pendiente ? <LoaderCircle className="animate-spin" /> : <Calculator />}
          {pendiente ? t("Guardando…") : t("Registrar el conteo")}
        </Button>
      </div>
    </form>
  )
}

interface FormularioDevolucionProps {
  jornada: Jornada
  cuadre: Cuadre
  onEnviar: () => void
  /** Sin él, el conteo ya no admite cambios */
  onCorregirConteo?: () => void
  onYaEntregado: () => void
}

/**
 * El cajero pide devolver a la bóveda todo lo contado y elige al supervisor que lo recibe y lo confirma. Las
 * piezas empiezan con las del conteo guardado en la pestaña.
 */
export function FormularioDevolucion({ jornada, cuadre, onEnviar, onCorregirConteo, onYaEntregado }: FormularioDevolucionProps) {
  const language = useLanguage()
  const t = useTranslate()
  const idJornada = jornada.idJornadaCaja
  const contado = cuadre.saldoFinalFisico ?? 0
  const envio = useSolicitarDevolucion(idJornada, cuadre.idCuadreCaja)
  const ultimoEnvio = useRef<{ firma: string; clave: string } | null>(null)
  const catalogo = useDenominaciones()
  const bovedas = useBovedasAgencia(jornada.idAgencia, true)
  const autorizadores = useAutorizadoresDotacion(idJornada, true)
  const valores = new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor]))
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<DevolucionForm, unknown, SolicitarDevolucion>({
    resolver: zodResolver(devolucionFormSchema(cuadre.idCuadreCaja, contado, valores)),
    defaultValues: { idBovedaDestino: '', autorizadoPor: '', observacion: '', cantidades: leerConteoGuardado(idJornada) },
  })
  const cantidades = useWatch({ control, name: 'cantidades' }) ?? {}
  const pendiente = envio.isPending

  const enviar = (solicitud: SolicitarDevolucion) => {
    onEnviar()
    ultimoEnvio.current = claveParaEnvio(ultimoEnvio.current, solicitud)
    envio.mutate({ solicitud, clave: ultimoEnvio.current.clave })
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(enviar)(event)}
      noValidate
      aria-busy={pendiente}
      className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
    >
      <fieldset disabled={pendiente} className="flex min-w-0 flex-col gap-6">
        <legend className="mb-2 text-sm text-muted-foreground">
          {t("Entrega a la bóveda los")} {formatearMonto(contado, language)} {t("que contaste. El supervisor que lo recibe debe ser otra persona.")}
        </legend>
        <SelectorBoveda
          id="dev-boveda"
          label={t("Bóveda que recibe")}
          error={localizarValidacionCaja(errors.idBovedaDestino?.message, language)}
          registro={register('idBovedaDestino')}
          consulta={bovedas}
        />
        <SelectorSupervisor
          id="dev-supervisor"
          label={t("Supervisor que recibe")}
          error={localizarValidacionCaja(errors.autorizadoPor?.message, language)}
          registro={register('autorizadoPor')}
          consulta={autorizadores}
        />
        <Campo id="dev-observacion" label={t("Observación (opcional)")} error={localizarValidacionCaja(errors.observacion?.message, language)}>
          <Textarea id="dev-observacion" rows={2} maxLength={OBSERVACION_CUADRE_MAXIMA} aria-invalid={!!errors.observacion} {...register('observacion')} />
        </Campo>
        {envio.isError && <ErrorApi error={envio.error} mensaje={mensajeErrorCaja(envio.error, 'devolver efectivo a la bóveda', SIN_CONFIRMAR_SOLICITUD, language)} />}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" className="min-h-11 rounded-xl px-6 font-semibold">
            {pendiente ? <LoaderCircle className="animate-spin" /> : <Send />}
            {pendiente ? t("Enviando…") : t("Solicitar la devolución")}
          </Button>
          {onCorregirConteo && (
            <Button type="button" variant="outline" onClick={onCorregirConteo} className="min-h-11 rounded-xl px-6">
              <Undo2 />
              {t("Corregir el conteo")}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onYaEntregado} className="min-h-11 rounded-xl px-6">
            {t("Ya la confirmó el supervisor")}
          </Button>
        </div>
      </fieldset>
      <Piezas
        id="dev-piezas"
        titulo={t("Piezas que devuelves")}
        cantidades={cantidades}
        registrar={(id) => register(`cantidades.${claveDenominacion(id)}`)}
        errores={errors.cantidades}
        deshabilitado={pendiente}
      />
    </form>
  )
}
