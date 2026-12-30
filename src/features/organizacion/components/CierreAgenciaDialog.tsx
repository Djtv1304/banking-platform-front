import { mascaraCuenta } from '@/shared/lib/mascara-cuenta'
import { useState, type ReactNode } from 'react'
import { Controller, useForm, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'
import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, FechaInput, Input } from '@/shared/ui'
import type { AgenciaDetalle, SituacionCierre } from '@/features/organizacion/api/agencias.contract'
import { CampoAgencia, inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { useActualizarAgencia, useSituacionCierre, useSolicitarCierre } from '@/features/organizacion/hooks/useAgenciasAdmin'
import { mensajeErrorAgenciaLocalizado } from '@/features/organizacion/lib/agencia-form'
import { a11yCampo } from '@/features/organizacion/lib/agencias'
import type { AvisoAgencia } from '@/features/organizacion/lib/aviso-agencia'
import {
  bloqueosPrevios, cierreSchema, faltaReasignar, payloadCierre, reasignacionSchema, type CierreForm, type ReasignacionForm,
} from '@/features/organizacion/lib/cierre'

interface Props {
  /** null = cerrado */
  agencia: AgenciaDetalle | null
  destinos: AgenciaDetalle[]
  puedeReasignar: boolean
  puedeCerrar: boolean
  onCerrar: () => void
  onGuardado: (idSolicitud: number) => void
  onRestaurarFoco: () => void
}

/**
 * PAR-005 · Asistente de cierre. El paso sale siempre de la situación actual (GET /cierre): primero
 * reasignar cuentas y créditos, después solicitar el cierre; ambos los aprueba otra persona.
 */
export function CierreAgenciaDialog({ agencia, onCerrar, onRestaurarFoco, ...props }: Props) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const situacion = useSituacionCierre(agencia?.idAgencia ?? null)
  const solicitar = useSolicitarCierre()
  const cerrar = () => { solicitar.reset(); onCerrar() }
  const guardado = (id: number) => { solicitar.reset(); props.onGuardado(id) }

  return (
    <Dialog open={agencia !== null} onOpenChange={(abierto) => !abierto && !solicitar.isPending && cerrar()}>
      <DialogContent showCloseButton={!solicitar.isPending} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="max-h-[90dvh] gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Cerrar oficina {codigo}', { codigo: agencia?.codigo ?? '' })}</DialogTitle>
          <DialogDescription>{t('Primero se reasignan sus cuentas y créditos; después se solicita el cierre. Otra persona aprueba cada paso.')}</DialogDescription>
        </DialogHeader>
        {agencia && (situacion.isError ? (
          <Aviso tono="error" error={situacion.error}>
            {mensajeErrorAgenciaLocalizado(toApiError(situacion.error), tKnown)}
            <Button variant="outline" onClick={() => void situacion.refetch()}>{t('Reintentar')}</Button>
          </Aviso>
        ) : situacion.isPending ? <Cargando texto={t('Revisando la oficina…')} /> : (
          <>
            <Situacion situacion={situacion.data} />
            {faltaReasignar(situacion.data)
              ? (props.puedeReasignar
                ? <Reasignacion agencia={agencia} situacion={situacion.data} destinos={props.destinos} solicitar={solicitar} onGuardado={guardado} />
                : <Aviso>{t('No tienes permiso para reasignar las cuentas de la oficina.')}</Aviso>)
              : (props.puedeCerrar
                ? <Cierre agencia={agencia} solicitar={solicitar} onGuardado={guardado} />
                : <Aviso>{t('No tienes permiso para solicitar el cierre de la oficina.')}</Aviso>)}
          </>
        ))}
      </DialogContent>
    </Dialog>
  )
}

function Situacion({ situacion: s }: { situacion: SituacionCierre }) {
  const t = useTranslate()
  const previos = bloqueosPrevios(s)
  return (
    <section aria-label={t('Situación de la oficina')} className="flex flex-col gap-3 text-sm">
      <dl className="grid grid-cols-2 gap-3">
        <div><dt className="text-muted-foreground">{t('Cuentas por reasignar')}</dt><dd className="text-base font-semibold text-heading">{s.totalCuentas}</dd></div>
        <div><dt className="text-muted-foreground">{t('Créditos por reasignar')}</dt><dd className="text-base font-semibold text-heading">{s.totalCreditos}</dd></div>
      </dl>
      {s.cuentas.length > 0 && (
        <details>
          <summary className="cursor-pointer text-link">{t('Ver cuentas ({mostradas} de {total})', { mostradas: s.cuentas.length, total: s.totalCuentas })}</summary>
          <ul className="mt-2 max-h-40 overflow-y-auto">
            {s.cuentas.map((c) => <li key={c.idCuenta}>{mascaraCuenta(c.numeroCuenta)} · {c.estado}</li>)}
          </ul>
        </details>
      )}
      {s.diferenciasSaldo.length > 0 && (
        <div>
          <p className="text-muted-foreground">{t('Saldo contable que no corresponde a sus cuentas ni créditos (quien aprueba lo verá):')}</p>
          <ul className="list-disc pl-5">{s.diferenciasSaldo.map((d) => <li key={d.codigoCuenta}>{t('Cuenta contable {codigo}: USD {importe}', { codigo: d.codigoCuenta, importe: d.importe })}</li>)}</ul>
        </div>
      )}
      {previos.length > 0 && (
        <Aviso tono="error">
          <p>{t('Atiende primero estos pendientes:')}</p>
          <ul className="list-disc pl-5">{previos.map((b) => <li key={b}>{b}</li>)}</ul>
        </Aviso>
      )}
    </section>
  )
}

type Solicitar = ReturnType<typeof useSolicitarCierre>

function ErrorSolicitud({ error }: { error: unknown }) {
  const tKnown = useTranslateKnown()
  const api = toApiError(error)
  return (
    <Aviso tono="error" error={api}>
      <p>{mensajeErrorAgenciaLocalizado(api, tKnown)}</p>
      {api.bloqueos.length > 0 && <ul className="list-disc pl-5">{api.bloqueos.map((b) => <li key={b}>{b}</li>)}</ul>}
    </Aviso>
  )
}

function Enviar({ solicitar, children, disabled }: { solicitar: Solicitar; children: ReactNode; disabled?: boolean }) {
  return (
    <Button type="submit" size="lg" disabled={solicitar.isPending || disabled} className="self-end rounded-lg px-4 font-semibold">
      {solicitar.isPending && <LoaderCircle className="animate-spin" />}
      {children}
    </Button>
  )
}

function Reasignacion({ agencia, situacion, destinos, solicitar, onGuardado }: {
  agencia: AgenciaDetalle
  situacion: SituacionCierre
  destinos: AgenciaDetalle[]
  solicitar: Solicitar
  onGuardado: (id: number) => void
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const { register, handleSubmit, formState: { errors } } = useForm<ReasignacionForm>({
    resolver: zodResolver(reasignacionSchema),
    defaultValues: { idAgenciaDestino: '', motivo: '' },
  })
  const enviar = handleSubmit((body) => solicitar.mutate({ idAgencia: agencia.idAgencia, body }, { onSuccess: (r) => onGuardado(r.idSolicitud) }))
  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4" aria-label={t('Reasignar cuentas y créditos')}>
      <h3 className="font-semibold text-heading">{t('Paso 1 · Reasignar cuentas y créditos')}</h3>
      <CampoAgencia id="cierre-destino" label={t('Oficina de destino')} error={errors.idAgenciaDestino?.message ? tKnown(errors.idAgenciaDestino.message) : undefined}>
        <select id="cierre-destino" className="h-11 rounded-xl border border-border bg-field px-3 text-base focus-visible:ring-2 focus-visible:ring-ring" {...a11yCampo('cierre-destino', errors.idAgenciaDestino?.message)} {...register('idAgenciaDestino')}>
          <option value="">{t('Elige la oficina')}</option>
          {destinos.map((d) => <option key={d.idAgencia} value={d.idAgencia}>{d.codigo} (ID {d.idAgencia})</option>)}
        </select>
      </CampoAgencia>
      <CampoAgencia id="cierre-motivo" label={t('Motivo')} error={errors.motivo?.message ? tKnown(errors.motivo.message) : undefined}>
        <Input id="cierre-motivo" autoComplete="off" maxLength={300} className={inputClassName} {...a11yCampo('cierre-motivo', errors.motivo?.message)} {...register('motivo')} />
      </CampoAgencia>
      {solicitar.isError && <ErrorSolicitud error={solicitar.error} />}
      <Enviar solicitar={solicitar} disabled={bloqueosPrevios(situacion).length > 0}>{t('Solicitar reasignación')}</Enviar>
    </form>
  )
}

function Fecha<T extends FieldValues>({ control, name, id, label, error }: { control: Control<T>; name: Path<T>; id: string; label: string; error?: string }) {
  const tKnown = useTranslateKnown()
  return (
    <div>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <FechaInput id={id} label={label} value={field.value} onChange={field.onChange} onBlur={field.onBlur} inputRef={field.ref}
            inputClassName={inputClassName} invalid={!!error} errorId={error ? `${id}-error` : undefined} />
        )}
      />
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-destructive">{tKnown(error)}</p>}
    </div>
  )
}

function Cierre({ agencia, solicitar, onGuardado }: { agencia: AgenciaDetalle; solicitar: Solicitar; onGuardado: (id: number) => void }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const [hoy] = useState(() => fechaEcuador())
  const { register, control, handleSubmit, formState: { errors } } = useForm<CierreForm>({
    resolver: zodResolver(cierreSchema(hoy, agencia.fechaCreacion.slice(0, 10))),
    defaultValues: {
      fechaCierre: hoy, resolucionCierre: '', motivo: '', fechaAvisoCierre: '',
      cierreDispuestoPorControl: false, fechaInformeAsambleaCierre: '',
    },
  })
  const porControl = useWatch({ control, name: 'cierreDispuestoPorControl' })
  const enviar = handleSubmit((datos) => solicitar.mutate({ idAgencia: agencia.idAgencia, body: payloadCierre(datos) }, { onSuccess: (r) => onGuardado(r.idSolicitud) }))
  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4" aria-label={t('Solicitar el cierre')}>
      <h3 className="font-semibold text-heading">{t('Paso 2 · Solicitar el cierre')}</h3>
      <Fecha control={control} name="fechaCierre" id="cierre-fecha" label={t('Fecha de cierre')} error={errors.fechaCierre?.message} />
      <CampoAgencia id="cierre-resolucion" label={t('Resolución del Consejo (cierre)')} error={errors.resolucionCierre?.message ? tKnown(errors.resolucionCierre.message) : undefined}>
        <Input id="cierre-resolucion" autoComplete="off" maxLength={100} className={inputClassName} {...a11yCampo('cierre-resolucion', errors.resolucionCierre?.message)} {...register('resolucionCierre')} />
      </CampoAgencia>
      <label className="flex items-start gap-2 text-sm text-heading">
        <input type="checkbox" className="mt-1 size-4" {...register('cierreDispuestoPorControl')} />
        {t('El cierre lo dispuso el organismo de control')}
      </label>
      {!porControl && <Fecha control={control} name="fechaAvisoCierre" id="cierre-aviso" label={t('Fecha del aviso a la Superintendencia y al público')} error={errors.fechaAvisoCierre?.message} />}
      <Fecha control={control} name="fechaInformeAsambleaCierre" id="cierre-informe" label={t('Informe a la Asamblea (opcional, puede registrarse después)')} />
      <CampoAgencia id="cierre-motivo" label={t('Motivo')} error={errors.motivo?.message ? tKnown(errors.motivo.message) : undefined}>
        <Input id="cierre-motivo" autoComplete="off" maxLength={300} className={inputClassName} {...a11yCampo('cierre-motivo', errors.motivo?.message)} {...register('motivo')} />
      </CampoAgencia>
      {solicitar.isError && <ErrorSolicitud error={solicitar.error} />}
      <Enviar solicitar={solicitar}>{t('Solicitar cierre')}</Enviar>
    </form>
  )
}

/** Lo único que admite una oficina cerrada: dejar constancia del informe a la Asamblea */
export function InformeCierreDialog({ agencia, onCerrar, onGuardado, onRestaurarFoco }: {
  agencia: AgenciaDetalle | null
  onCerrar: () => void
  onGuardado: (mensaje: AvisoAgencia) => void
  onRestaurarFoco: () => void
}) {
  const t = useTranslate()
  return (
    <Dialog open={agencia !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Informe a la Asamblea de {codigo}', { codigo: agencia?.codigo ?? '' })}</DialogTitle>
          <DialogDescription>{t('Registra la fecha en que el cierre se informó a la Asamblea.')}</DialogDescription>
        </DialogHeader>
        {agencia && <Informe key={agencia.idAgencia} agencia={agencia} onGuardado={onGuardado} />}
      </DialogContent>
    </Dialog>
  )
}

function Informe({ agencia, onGuardado }: { agencia: AgenciaDetalle; onGuardado: (mensaje: AvisoAgencia) => void }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const actualizar = useActualizarAgencia()
  const [fecha, setFecha] = useState(agencia.fechaInformeAsambleaCierre ?? '')
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(fecha)
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!valida) return
        actualizar.mutate(
          { idAgencia: agencia.idAgencia, body: { fechaInformeAsambleaCierre: fecha } },
          { onSuccess: () => onGuardado({ tipo: 'editada', codigo: agencia.codigo, id: agencia.idAgencia }) },
        )
      }}
    >
      <FechaInput id="informe-cierre" label={t('Fecha del informe')} value={fecha} onChange={setFecha} onBlur={() => undefined} inputClassName={inputClassName} />
      {actualizar.isError && <Aviso tono="error" error={actualizar.error}>{mensajeErrorAgenciaLocalizado(toApiError(actualizar.error), tKnown)}</Aviso>}
      <Button type="submit" size="lg" disabled={!valida || actualizar.isPending} className="self-end">{actualizar.isPending ? t('Guardando…') : t('Guardar')}</Button>
    </form>
  )
}
