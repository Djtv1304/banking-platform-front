import { useRef, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Send, ShieldCheck, TriangleAlert } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Label, Textarea } from '@/shared/ui'
import { useDenominaciones } from '@/features/catalogos'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { Jornada, SolicitarDotacion, SolicitudDotacion, TipoDotacion } from '@/features/caja/api/caja.contract'
import { CuadriculaDenominaciones } from '@/features/caja/components/CuadriculaDenominaciones'
import { useAutorizadoresDotacion, useBovedasAgencia, useSolicitarDotacion } from '@/features/caja/hooks/useCaja'
import {
  armarDesglose,
  claveDenominacion,
  claveParaEnvio,
  DOTACION_VACIA,
  dotacionFormSchema,
  erroresPorDenominacion,
  OBSERVACION_MAXIMA,
  piezasInsuficientes,
  totalDesglose,
  type DotacionForm,
} from '@/features/caja/lib/dotacion'
import { etiquetaTipoDotacion, formatearMonto } from '@/features/caja/lib/formato'

const selectClassName =
  'h-[52px] w-full rounded-xl border border-border bg-field px-4 text-base text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 aria-invalid:border-destructive dark:scheme-dark'

const SIN_CONFIRMAR_SOLICITUD = 'No pudimos confirmar si la solicitud se envió. Vuelve a enviarla: si ya llegó, no se duplica.'

function Campo({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <Label htmlFor={id} className="text-[15px] font-semibold text-heading">
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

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
  const activas = (bovedas.data ?? []).filter((item) => item.estado.trim().toUpperCase() === 'A')
  const boveda = activas.find((item) => String(item.idBoveda) === idBoveda) ?? null
  const supervisores = autorizadores.data ?? []
  const valores = new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor]))
  const desglose = armarDesglose(cantidades)
  const total = totalDesglose(desglose, valores)
  const faltan = boveda ? piezasInsuficientes(desglose, boveda) : []
  const disponibles = boveda ? new Map(boveda.denominaciones.map((item) => [item.idDenominacion, item.cantidadActual])) : undefined
  const errorPiezas = (errors.cantidades as { message?: string } | undefined)?.message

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
        if (field.includes('desglose') || campo === 'cantidad' || campo === 'idDenominacion') setError('cantidades', { message })
        else if (campo === 'idBoveda' || campo === 'autorizadoPor' || campo === 'observacion') setError(campo, { message }, { shouldFocus: true })
      }
    }
  }

  const opcionVacia = (cargando: boolean, hay: boolean, elegir: string, ninguno: string) => (cargando ? 'Cargando…' : hay ? elegir : ninguno)

  return (
    <Dialog open={open} onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent
        showCloseButton={!pendiente}
        // Un clic fuera no descarta lo que se lleva contado
        onInteractOutside={(event) => event.preventDefault()}
        className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden rounded-3xl border border-border bg-card p-0 sm:max-w-5xl"
      >
        <DialogHeader className="gap-2 border-b border-border px-6 pt-6 pb-5 sm:px-8 sm:pt-8">
          <DialogTitle className="pr-8 text-2xl font-bold tracking-tight text-heading">Solicitar dotación</DialogTitle>
          <DialogDescription className="text-base">
            Dotación {etiquetaTipoDotacion(tipoDotacion).toLowerCase()} para tu ventanilla.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          <form
            id="form-dotacion"
            onSubmit={(event) => void handleSubmit(enviar)(event)}
            noValidate
            aria-busy={pendiente}
            className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
          >
            <fieldset disabled={pendiente} className="flex min-w-0 flex-col gap-6">
              <legend className="sr-only">Datos de la solicitud</legend>
              <Campo id="dot-boveda" label="Bóveda que entrega" error={errors.idBoveda?.message ?? (bovedas.isError ? mensajeErrorCaja(bovedas.error, 'consultar las bóvedas') : undefined)}>
                <select
                  id="dot-boveda"
                  className={selectClassName}
                  disabled={activas.length === 0}
                  aria-invalid={!!errors.idBoveda}
                  aria-describedby={errors.idBoveda || bovedas.isError ? 'dot-boveda-error' : undefined}
                  {...register('idBoveda')}
                >
                  <option value="">{opcionVacia(bovedas.isFetching, activas.length > 0, 'Elige la bóveda', 'Sin bóvedas activas en tu agencia')}</option>
                  {activas.map((item) => (
                    <option key={item.idBoveda} value={String(item.idBoveda)}>
                      {item.codigoBoveda} · {item.tipoBoveda}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo
                id="dot-autorizador"
                label="Supervisor que confirma"
                error={errors.autorizadoPor?.message ?? (autorizadores.isError ? mensajeErrorCaja(autorizadores.error, 'consultar los supervisores') : undefined)}
              >
                <select
                  id="dot-autorizador"
                  className={selectClassName}
                  disabled={supervisores.length === 0}
                  aria-invalid={!!errors.autorizadoPor}
                  aria-describedby={errors.autorizadoPor || autorizadores.isError ? 'dot-autorizador-error' : undefined}
                  {...register('autorizadoPor')}
                >
                  <option value="">
                    {opcionVacia(autorizadores.isFetching, supervisores.length > 0, 'Elige el supervisor', 'Sin supervisores activos en tu agencia')}
                  </option>
                  {supervisores.map((item) => (
                    <option key={item.idUsuario} value={String(item.idUsuario)}>
                      {item.nombreCompleto}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo id="dot-observacion" label="Observación (opcional)" error={errors.observacion?.message}>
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
                <p>El efectivo entra a tu ventanilla cuando el supervisor confirma que te lo entregó. Si cambia el día contable, la solicitud caduca.</p>
              </div>
            </fieldset>

            <section aria-labelledby="dot-piezas" className="flex min-w-0 flex-col gap-4">
              <header className="flex flex-col gap-1">
                <h3 id="dot-piezas" className="text-[15px] font-semibold text-heading">
                  Piezas que necesitas
                </h3>
                <p className="text-sm text-muted-foreground">
                  {boveda ? 'Junto a cada cantidad ves cuántas piezas hay en la bóveda.' : 'Cantidad de billetes y monedas por denominación.'}
                </p>
              </header>
              {catalogo.isError ? (
                <Aviso tono="error">No pudimos cargar las denominaciones. Cierra y vuelve a intentarlo.</Aviso>
              ) : (
                <CuadriculaDenominaciones
                  denominaciones={catalogo.data}
                  cantidades={cantidades}
                  registrar={(id) => register(`cantidades.${claveDenominacion(id)}`)}
                  errores={erroresPorDenominacion(errors.cantidades)}
                  disponibles={disponibles}
                  deshabilitado={pendiente}
                />
              )}
              {errorPiezas && <p className="text-sm text-destructive">{errorPiezas}</p>}
              {faltan.length > 0 && (
                <p role="note" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  La bóveda no tiene suficientes piezas en {faltan.length === 1 ? 'una denominación' : `${faltan.length} denominaciones`}. El supervisor
                  no podrá confirmarla así.
                </p>
              )}
            </section>
          </form>

          {envio.isError && (
            <div className="mt-6">
              <Aviso tono="error">{mensajeErrorCaja(envio.error, 'solicitar dotaciones', SIN_CONFIRMAR_SOLICITUD)}</Aviso>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border bg-card px-6 py-5 sm:px-8">
          <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
            Total <span className="ml-1 text-lg font-bold text-heading tabular-nums">{formatearMonto(total)}</span>
          </p>
          <Button type="button" variant="outline" disabled={pendiente} onClick={cerrar} className="min-h-11 rounded-xl px-6">
            Cancelar
          </Button>
          <Button type="submit" form="form-dotacion" disabled={pendiente} className="min-h-11 rounded-xl px-6 font-semibold">
            {pendiente ? <LoaderCircle className="animate-spin" /> : <Send />}
            {pendiente ? 'Enviando…' : 'Enviar solicitud'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
