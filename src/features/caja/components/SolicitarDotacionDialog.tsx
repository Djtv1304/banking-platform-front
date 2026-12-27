import { localizarValidacionCaja, localizarErroresPiezas } from '@/features/caja/lib/localizacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Send, ShieldCheck, TriangleAlert } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Textarea } from '@/shared/ui'
import { useDenominaciones } from '@/features/catalogos'
import { armarDesglose, claveDenominacion, CuadriculaDenominaciones, erroresPorDenominacion, totalDesglose } from '@/features/boveda'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import { Campo, SelectorBoveda, SelectorSupervisor } from '@/features/caja/components/Campos'
import type { Jornada, SolicitarDotacion, SolicitudDotacion, TipoDotacion } from '@/features/caja/api/caja.contract'
import { useAutorizadoresDotacion, useBovedasAgencia, useSolicitarDotacion } from '@/features/caja/hooks/useCaja'
import {
  bovedasActivas,
  claveParaEnvio,
  DOTACION_VACIA,
  dotacionFormSchema,
  OBSERVACION_MAXIMA,
  piezasInsuficientes,
  type DotacionForm,
} from '@/features/caja/lib/dotacion'
import { etiquetaTipoDotacion, formatearMonto, jornadaSuperoCorte } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR_SOLICITUD = 'No pudimos confirmar si la solicitud se envió. Vuelve a enviarla: si ya llegó, no se duplica.'

interface SolicitarDotacionDialogProps {
  jornada: Jornada
  tipoDotacion: TipoDotacion
  open: boolean
  onCerrar: () => void
  onEnviada: (solicitud: SolicitudDotacion) => void
}

/**
 * E7-02 paso 1 · El cajero pide el efectivo a la bóveda de su agencia y elige qué supervisor se lo
 * entregará. El efectivo no entra a la ventanilla hasta que ese supervisor confirma.
 */
export function SolicitarDotacionDialog({ jornada, tipoDotacion, open, onCerrar, onEnviada }: SolicitarDotacionDialogProps) {
  const language = useLanguage()
  const t = useTranslate()
  const envio = useSolicitarDotacion(jornada.idJornadaCaja)
  const ultimoEnvio = useRef<{ firma: string; clave: string } | null>(null)
  const catalogo = useDenominaciones()
  const bovedas = useBovedasAgencia(jornada.idAgencia, open)
  const autorizadores = useAutorizadoresDotacion(jornada.idJornadaCaja, open)
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<DotacionForm, unknown, SolicitarDotacion>({
    resolver: zodResolver(dotacionFormSchema(tipoDotacion)),
    defaultValues: DOTACION_VACIA,
  })
  const idBoveda = useWatch({ control, name: 'idBoveda' })
  const cantidades = useWatch({ control, name: 'cantidades' }) ?? {}

  const pendiente = envio.isPending
  const boveda = bovedasActivas(bovedas.data).find((item) => String(item.idBoveda) === idBoveda) ?? null
  const valores = new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor]))
  const desglose = armarDesglose(cantidades)
  const total = totalDesglose(desglose, valores)
  const faltan = boveda ? piezasInsuficientes(desglose, boveda) : []
  const disponibles = boveda ? new Map(boveda.denominaciones.map((item) => [item.idDenominacion, item.cantidadActual])) : undefined
  const errorPiezas = (errors.cantidades as { message?: string } | undefined)?.message
  // Solo informa: el backend vuelve a exigir el mínimo vigente al pedir y al confirmar
  const minimo = tipoDotacion === 'INICIAL' ? (jornada.montoMinimoApertura ?? null) : null
  const bajoMinimo = minimo !== null && total > 0 && total < minimo

  const cerrar = () => {
    if (pendiente) return
    reset(DOTACION_VACIA)
    envio.reset()
    ultimoEnvio.current = null
    onCerrar()
  }

  const enviar = async (solicitud: SolicitarDotacion) => {
    const actual = claveParaEnvio(ultimoEnvio.current, solicitud)
    ultimoEnvio.current = actual
    try {
      const creada = await envio.mutateAsync({ solicitud, clave: actual.clave })
      reset(DOTACION_VACIA)
      envio.reset()
      ultimoEnvio.current = null
      onEnviada(creada)
    } catch (error) {
      for (const { field, message } of toApiError(error).fields) {
        const campo = field.split('.').pop() ?? field
        if (field.includes('desglose') || campo === 'cantidad' || campo === 'idDenominacion') setError('cantidades', { type: 'detalle-externo', message })
        else if (campo === 'idBoveda' || campo === 'autorizadoPor' || campo === 'observacion') setError(campo, { type: 'detalle-externo', message }, { shouldFocus: true })
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent
        showCloseButton={!pendiente}
        // Un clic fuera no descarta lo que se lleva contado
        onInteractOutside={(event) => event.preventDefault()}
        className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden rounded-3xl border border-border bg-card p-0 sm:max-w-5xl"
      >
        <DialogHeader className="gap-2 border-b border-border px-6 pt-6 pb-5 sm:px-8 sm:pt-8">
          <DialogTitle className="pr-8 text-2xl font-bold tracking-tight text-heading">{t("Solicitar dotación")}</DialogTitle>
          <DialogDescription className="text-base">
            {t("Dotación")} {etiquetaTipoDotacion(tipoDotacion, language).toLowerCase()} {t("para tu ventanilla.")}
            {minimo !== null && (
              <>
                {' '}{t("El monto mínimo de apertura de tu agencia es")} <span className="font-semibold text-heading tabular-nums">{formatearMonto(minimo, language)}</span>.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {jornadaSuperoCorte(jornada) && (
            <div className="mb-6">
              <Aviso tono="error">{t("La jornada superó su corte contable. Debe cerrarla antes de pedir efectivo.")}</Aviso>
            </div>
          )}
          <form
            id="form-dotacion"
            onSubmit={(event) => void handleSubmit(enviar)(event)}
            noValidate
            aria-busy={pendiente}
            className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
          >
            <fieldset disabled={pendiente} className="flex min-w-0 flex-col gap-6">
              <legend className="sr-only">{t("Datos de la solicitud")}</legend>
              <SelectorBoveda id="dot-boveda" label={t("Bóveda que entrega")} error={errors.idBoveda?.type === 'detalle-externo' ? errors.idBoveda.message : localizarValidacionCaja(errors.idBoveda?.message, language)} registro={register('idBoveda')} consulta={bovedas} />
              <SelectorSupervisor
                id="dot-autorizador"
                label={t("Autorizador que confirma")}
                error={errors.autorizadoPor?.type === 'detalle-externo' ? errors.autorizadoPor.message : localizarValidacionCaja(errors.autorizadoPor?.message, language)}
                registro={register('autorizadoPor')}
                consulta={autorizadores}
              />

              <Campo id="dot-observacion" label={t("Observación (opcional)")} error={errors.observacion?.type === 'detalle-externo' ? errors.observacion.message : localizarValidacionCaja(errors.observacion?.message, language)}>
                <Textarea
                  id="dot-observacion"
                  rows={3}
                  maxLength={OBSERVACION_MAXIMA}
                  aria-invalid={!!errors.observacion}
                  aria-describedby={errors.observacion ? 'dot-observacion-error' : undefined}
                  {...register('observacion')}
                />
              </Campo>

              <div className="flex items-start gap-3 rounded-2xl border border-info/60 bg-info/15 p-4 text-sm text-foreground">
                <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-heading" />
                <p>{t("El efectivo entra a tu ventanilla cuando el supervisor confirma que te lo entregó. Si cambia el día contable, la solicitud caduca.")}</p>
              </div>
            </fieldset>

            <section aria-labelledby="dot-piezas" className="flex min-w-0 flex-col gap-4">
              <header className="flex flex-col gap-1">
                <h3 id="dot-piezas" className="text-[15px] font-semibold text-heading">
                  {t("Piezas que necesitas")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {boveda ? t("Junto a cada cantidad ves cuántas piezas hay en la bóveda.") : t("Cantidad de billetes y monedas por denominación.")}
                </p>
              </header>
              {catalogo.isError ? (
                <Aviso tono="error">{t("No pudimos cargar las denominaciones. Cierra y vuelve a intentarlo.")}</Aviso>
              ) : (
                <CuadriculaDenominaciones
                  denominaciones={catalogo.data}
                  cantidades={cantidades}
                  registrar={id => ({ ...register(`cantidades.${claveDenominacion(id)}`), formatoNumerico: 'entero' as const })}
                  errores={localizarErroresPiezas(erroresPorDenominacion(errors.cantidades), language)}
                  disponibles={disponibles}
                  deshabilitado={pendiente}
                />
              )}
              {errorPiezas && <p className="text-sm text-destructive">{(errors.cantidades as { type?: string } | undefined)?.type === 'detalle-externo' ? errorPiezas : localizarValidacionCaja(errorPiezas, language)}</p>}
              {faltan.length > 0 && (
                <p role="note" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {t("La bóveda no tiene suficientes piezas en")} {faltan.length === 1 ? 'una denominación' : `${faltan.length} denominaciones`}{t(". El supervisor no podrá confirmarla así.")}
                </p>
              )}
              {bajoMinimo && minimo !== null && (
                <p role="note" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {t("El total no alcanza el monto mínimo de apertura (")}{formatearMonto(minimo, language)}{t("). La solicitud será rechazada así.")}
                </p>
              )}
            </section>
          </form>

          {envio.isError && (
            <div className="mt-6">
              <ErrorApi error={envio.error} mensaje={mensajeErrorCaja(envio.error, 'solicitar dotaciones', SIN_CONFIRMAR_SOLICITUD, language)} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border bg-card px-6 py-5 sm:px-8">
          <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
            {t("Total")} <span className="ml-1 text-lg font-bold text-heading tabular-nums">{formatearMonto(total, language)}</span>
          </p>
          <Button type="button" variant="outline" disabled={pendiente} onClick={cerrar} className="min-h-11 rounded-xl px-6">
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="form-dotacion" disabled={pendiente} className="min-h-11 rounded-xl px-6 font-semibold">
            {pendiente ? <LoaderCircle className="animate-spin" /> : <Send />}
            {pendiente ? t("Enviando…") : t("Enviar solicitud")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
