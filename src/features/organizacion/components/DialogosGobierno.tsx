import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { SelectorCliente } from '@/features/notificaciones'
import { anotarRegistro, anularMiembro, cesarDignidad, crearOrgano, designar, registrarCese, registrarMiembro } from '@/features/organizacion/api/gobierno.api'
import { CALIDADES, CAUSAS, MODALIDADES, TIPOS_ORGANO, type AvisoGobierno, type Dignidad, type Gobierno, type Miembro } from '@/features/organizacion/api/gobierno.contract'
import { inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { Campo, DialogoFormulario, Fecha, Seleccion } from '@/features/organizacion/components/FormularioOrganigrama'
import { PreguntasImpedimentos } from '@/features/organizacion/components/PreguntasImpedimentos'
import { usePreguntas } from '@/features/organizacion/hooks/useExpediente'
import { useEscrituraGobierno, useReemplazables } from '@/features/organizacion/hooks/useGobierno'
import {
  admitePuesto, cargosDe, conCalidad, cuerpoCese, cuerpoDignidad, cuerpoMiembro, cuerpoOrgano, esquemaCese, esquemaCeseDignidad, esquemaDignidad, esquemaMiembro,
  esquemaOrgano, esquemaRegistro, mensajeDesignacion, mensajeGobierno, NOMBRE_CARGO, NOMBRE_CAUSA, NOMBRE_MODALIDAD, NOMBRE_TIPO, puestosDe,
} from '@/features/organizacion/lib/gobierno'
import type { Respuestas } from '@/features/organizacion/lib/expediente'
import { campo } from '@/features/organizacion/lib/organigrama'
import { useTranslate } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'
import { DialogoConfirmacion, ErrorApi, Input, Textarea } from '@/shared/ui'

export interface Guardado {
  avisos?: AvisoGobierno[]
  /** Quien ocupa el puesto tras un cese */
  asume?: Miembro | null
  /** Una anulación rechazada: se explica en la página */
  rechazo?: unknown
  /** Primer día en que se ve lo guardado */
  desde?: string
  /** Lo guardado solo se ve en su propio período: la página se mueve a `desde` aunque sea anterior */
  historico?: boolean
}
interface Cierre {
  onCerrar: () => void
  onGuardado: (guardado: Guardado) => void
}

export function OrganoDialog({ onCerrar, onGuardado }: Cierre) {
  const t = useTranslate()
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaOrgano),
    defaultValues: { tipo: '' as never, nombre: '', atribuciones: '', modalidadAsamblea: '' as const, principalesEstatuto: '', aniosPeriodo: '', antiguedadMinimaAnios: '' },
  })
  const tipo = useWatch({ control, name: 'tipo' })
  const guardar = useEscrituraGobierno(crearOrgano)

  return (
    <DialogoFormulario
      titulo={t('Nuevo órgano')}
      descripcion={t('Solo puede haber un órgano activo de cada tipo.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeGobierno}
      onSubmit={handleSubmit((v) => guardar.mutate(cuerpoOrgano(v), { onSuccess: () => onGuardado({}) }))}
    >
      <Campo id="organo-tipo" label={t('Tipo')} error={errors.tipo?.message}>
        <Seleccion {...campo('organo-tipo', errors.tipo?.message)} {...register('tipo')}>
          <option value="">{t('Elige una opción.')}</option>
          {TIPOS_ORGANO.map((valor) => <option key={valor} value={valor}>{t(NOMBRE_TIPO[valor])}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="organo-nombre" label={t('Nombre')} error={errors.nombre?.message}>
        <Input {...campo('organo-nombre', errors.nombre?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('nombre')} />
      </Campo>
      <Campo id="organo-atribuciones" label={t('Atribuciones')} error={errors.atribuciones?.message}>
        <Textarea {...campo('organo-atribuciones', errors.atribuciones?.message)} rows={3} maxLength={2000} {...register('atribuciones')} />
      </Campo>
      {tipo === 'AsambleaGeneral' && <Campo id="organo-modalidad" label={t('Modalidad de la asamblea')} error={errors.modalidadAsamblea?.message}>
        <Seleccion {...campo('organo-modalidad', errors.modalidadAsamblea?.message)} {...register('modalidadAsamblea')}>
          <option value="">{t('Elige una opción.')}</option>
          {MODALIDADES.map((valor) => <option key={valor} value={valor}>{t(NOMBRE_MODALIDAD[valor])}</option>)}
        </Seleccion>
      </Campo>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="organo-principales" label={t('Principales según el estatuto')} error={errors.principalesEstatuto?.message}>
          <Input {...campo('organo-principales', errors.principalesEstatuto?.message)} className={inputClassName} inputMode="numeric" maxLength={3} autoComplete="off" {...register('principalesEstatuto')} />
        </Campo>
        <Campo id="organo-anios" label={t('Años del período')} error={errors.aniosPeriodo?.message}>
          <Input {...campo('organo-anios', errors.aniosPeriodo?.message)} className={inputClassName} inputMode="numeric" maxLength={1} autoComplete="off" {...register('aniosPeriodo')} />
        </Campo>
      </div>
      <Campo id="organo-antiguedad" label={t('Antigüedad mínima del estatuto (años)')} error={errors.antiguedadMinimaAnios?.message} ayuda={t('Opcional.')}>
        <Input {...campo('organo-antiguedad', errors.antiguedadMinimaAnios?.message, t('Opcional.'))} className={inputClassName} inputMode="numeric" maxLength={2} autoComplete="off" {...register('antiguedadMinimaAnios')} />
      </Campo>
    </DialogoFormulario>
  )
}

export function MiembroDialog({ gobierno, onCerrar, onGuardado }: Cierre & { gobierno: Gobierno }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaMiembro),
    defaultValues: {
      idOrgano: '', cargo: '' as never, idCliente: '', calidad: 'Principal' as const, idPrincipal: '', fechaEleccion: '', fechaRegistro: '', referenciaActa: '',
      referenciaResolucion: '', completaPeriodo: false, idMiembroOrigen: '', esHistorico: false, dignidad: '' as const, fechaFin: '', fechaCese: '', respuestas: {} as Respuestas,
    },
  })
  const { idOrgano, cargo, calidad, esHistorico, completaPeriodo, dignidad } = useWatch({ control })
  const organos = gobierno.organos.filter((o) => cargosDe(o).length > 0)
  const organo = organos.find((o) => String(o.idOrgano) === idOrgano)
  const secretario = cargo === 'Secretario'
  const conPuesto = admitePuesto({ esHistorico, cargo, calidad })
  const suplente = conCalidad(cargo ?? '') && calidad === 'Suplente'
  const mismoCargo = (m: Miembro) => m.idOrgano === organo?.idOrgano && m.cargo === cargo
  const principales = gobierno.miembros.filter((m) => mismoCargo(m) && m.calidad === 'Principal' && (esHistorico || m.fechaCese === null))
  const reemplazables = useReemplazables(gobierno).filter((m) => mismoCargo(m) && m.calidad === (suplente ? 'Suplente' : 'Principal'))
  const guardar = useEscrituraGobierno(registrarMiembro, 0)
  const preguntas = usePreguntas(cargo && !secretario && !esHistorico ? { cargo } : null)
  // Una elección hecha para otro órgano, cargo o calidad ya no vale
  const limpiar = () => { setValue('idPrincipal', ''); setValue('idMiembroOrigen', ''); setValue('dignidad', ''); setValue('respuestas', {}) }
  const ayudaPersona = t('Si no aparece, cierra y consulta una fecha en que estaba en el cargo.')

  return (
    <DialogoFormulario
      titulo={t('Registrar miembro')}
      descripcion={t('El período empieza en la fecha de registro ante la SEPS.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeGobierno}
      onSubmit={handleSubmit((v) => {
        const declarado = preguntas.preparar(v.respuestas)
        if (!declarado) return
        guardar.mutate({ ...cuerpoMiembro(v), ...declarado }, {
          onSuccess: ({ avisos }, enviado) => onGuardado({
            avisos, historico: enviado.esHistorico,
            desde: (enviado.esHistorico ? enviado.fechaRegistro : enviado.fechaEleccion ?? enviado.fechaRegistro) ?? undefined,
          }),
        })
      })}
    >
      <Campo id="miembro-organo" label={t('Órgano')} error={errors.idOrgano?.message}>
        <Seleccion {...campo('miembro-organo', errors.idOrgano?.message)} {...register('idOrgano', { onChange: () => { setValue('cargo', '' as never); limpiar() } })}>
          <option value="">{t('Elige una opción.')}</option>
          {organos.map((o) => <option key={o.idOrgano} value={o.idOrgano}>{o.nombre}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="miembro-cargo" label={t('Cargo')} error={errors.cargo?.message}>
        <Seleccion {...campo('miembro-cargo', errors.cargo?.message)} disabled={!organo} {...register('cargo', { onChange: limpiar })}>
          <option value="">{t('Elige una opción.')}</option>
          {organo && cargosDe(organo).map((valor) => <option key={valor} value={valor}>{t(NOMBRE_CARGO[valor])}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="miembro-cliente" label={t('Cliente')} error={errors.idCliente?.message}>
        <Controller control={control} name="idCliente" render={({ field }) => <SelectorCliente id="miembro-cliente" className={inputClassName} onChange={(valor) => { field.onChange(valor); setValue('respuestas', {}) }} />} />
      </Campo>
      {conCalidad(cargo ?? '') && <Campo id="miembro-calidad" label={t('Calidad')}>
        <Seleccion id="miembro-calidad" {...register('calidad', { onChange: limpiar })}>
          {CALIDADES.map((valor) => <option key={valor} value={valor}>{t(valor)}</option>)}
        </Seleccion>
      </Campo>}
      {suplente && <Campo id="miembro-principal" label={esHistorico ? t('Suplente de (opcional)') : t('Suplente de')} error={errors.idPrincipal?.message} ayuda={ayudaPersona}>
        <Seleccion {...campo('miembro-principal', errors.idPrincipal?.message, ayudaPersona)} {...register('idPrincipal')}>
          <option value="">{t('Elige una persona')}</option>
          {principales.map((m) => <option key={m.idMiembro} value={m.idMiembro ?? ''}>{m.nombre}</option>)}
        </Seleccion>
      </Campo>}
      {!secretario && <label className="flex items-center gap-2 text-sm font-semibold text-heading">
        <input type="checkbox" className="size-4" {...register('esHistorico')} />
        {t('Es un período anterior')}
      </label>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="miembro-eleccion" label={secretario ? t('Fecha de designación') : conCalidad(cargo ?? '') && !esHistorico ? t('Fecha de elección') : t('Fecha de elección (opcional)')} error={errors.fechaEleccion?.message}>
          <Fecha {...campo('miembro-eleccion', errors.fechaEleccion?.message)} max={hoy} {...register('fechaEleccion')} />
        </Campo>
        {!secretario && <Campo id="miembro-registro" label={esHistorico ? t('Fecha de registro') : t('Fecha de registro (opcional)')} error={errors.fechaRegistro?.message}>
          <Fecha {...campo('miembro-registro', errors.fechaRegistro?.message)} max={hoy} {...register('fechaRegistro')} />
        </Campo>}
        {!secretario && esHistorico && <>
          <Campo id="miembro-fin" label={t('Fin de período')} error={errors.fechaFin?.message}>
            <Fecha {...campo('miembro-fin', errors.fechaFin?.message)} {...register('fechaFin')} />
          </Campo>
          <Campo id="miembro-cese" label={t('Fecha de cese (opcional)')} error={errors.fechaCese?.message}>
            <Fecha {...campo('miembro-cese', errors.fechaCese?.message)} max={hoy} {...register('fechaCese')} />
          </Campo>
        </>}
      </div>
      {!secretario && <label className="flex items-center gap-2 text-sm font-semibold text-heading">
        <input type="checkbox" className="size-4" {...register('completaPeriodo')} />
        {t('Completa el período de otra persona')}
      </label>}
      {!secretario && !esHistorico && <Campo id="miembro-origen" label={completaPeriodo ? t('Reemplaza a') : t('Reemplaza a (opcional)')} error={errors.idMiembroOrigen?.message} ayuda={ayudaPersona}>
        <Seleccion {...campo('miembro-origen', errors.idMiembroOrigen?.message, ayudaPersona)} {...register('idMiembroOrigen')}>
          <option value="">{t('Elige una persona')}</option>
          {reemplazables.map((m) => <option key={m.idMiembro} value={m.idMiembro ?? ''}>{m.nombre}</option>)}
        </Seleccion>
      </Campo>}
      {conPuesto && <Campo id="miembro-puesto" label={t('Puesto (opcional)')}>
        <Seleccion id="miembro-puesto" {...register('dignidad')}>
          <option value="">{t('Sin puesto')}</option>
          {puestosDe(organo).map((valor) => <option key={valor} value={valor}>{t(valor)}</option>)}
        </Seleccion>
      </Campo>}
      {(secretario || (conPuesto && dignidad)) && <Campo id="miembro-resolucion" label={t('Resolución')} error={errors.referenciaResolucion?.message}>
        <Input {...campo('miembro-resolucion', errors.referenciaResolucion?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('referenciaResolucion')} />
      </Campo>}
      {!secretario && <Campo id="miembro-acta" label={t('Acta de elección (opcional)')} error={errors.referenciaActa?.message}>
        <Input {...campo('miembro-acta', errors.referenciaActa?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('referenciaActa')} />
      </Campo>}
      {preguntas.error && <ErrorApi error={preguntas.error} reintentar={preguntas.reintentar} />}
      <Controller control={control} name="respuestas" render={({ field }) => <PreguntasImpedimentos codigos={preguntas.codigos} valor={field.value} onCambiar={field.onChange} errores={preguntas.errores} />} />
    </DialogoFormulario>
  )
}

export function RegistroDialog({ miembro, idMiembro, onCerrar, onGuardado }: Cierre & { miembro: Miembro; idMiembro: number }) {
  const t = useTranslate()
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(esquemaRegistro(miembro)), defaultValues: { fechaRegistro: '' } })
  const guardar = useEscrituraGobierno((fechaRegistro: string) => anotarRegistro(idMiembro, { fechaRegistro, version: miembro.version }))

  return (
    <DialogoFormulario
      titulo={t('Anotar registro de {nombre}', { nombre: miembro.nombre })}
      descripcion={miembro.vigenteDesde ? t('Ya está en el cargo: anotar el registro ante la SEPS no cambia su período.') : t('El período empieza en la fecha de registro ante la SEPS.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeGobierno}
      onSubmit={handleSubmit((v) => guardar.mutate(v.fechaRegistro, { onSuccess: ({ avisos }) => onGuardado({ avisos, desde: v.fechaRegistro }) }))}
    >
      <Campo id="registro-fecha" label={t('Fecha de registro')} error={errors.fechaRegistro?.message}>
        <Fecha {...campo('registro-fecha', errors.fechaRegistro?.message)} max={fechaEcuador()} {...register('fechaRegistro')} />
      </Campo>
    </DialogoFormulario>
  )
}

export function DesignarDialog({ miembro, idMiembro, puestos, onCerrar, onGuardado }: Cierre & { miembro: Miembro; idMiembro: number; puestos: readonly Dignidad[] }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaDignidad),
    defaultValues: { dignidad: '' as never, desde: hoy, referenciaResolucion: '', fechaCapacitacion: '' },
  })
  const dignidad = useWatch({ control, name: 'dignidad' }) as Dignidad | ''
  const guardar = useEscrituraGobierno((v: Parameters<typeof cuerpoDignidad>[0]) => designar(idMiembro, cuerpoDignidad(v, miembro.version)))

  return (
    <DialogoFormulario
      titulo={t('Designar a {nombre}', { nombre: miembro.nombre })}
      descripcion={t('Si otra persona tiene ese puesto, su designación termina en la fecha indicada.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeDesignacion}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: ({ avisos }) => onGuardado({ avisos, desde: v.desde }) }))}
    >
      <Campo id="designar-puesto" label={t('Puesto')} error={errors.dignidad?.message}>
        <Seleccion {...campo('designar-puesto', errors.dignidad?.message)} {...register('dignidad')}>
          <option value="">{t('Elige una opción.')}</option>
          {puestos.map((valor) => <option key={valor} value={valor}>{t(valor)}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="designar-desde" label={t('Desde')} error={errors.desde?.message}>
        <Fecha {...campo('designar-desde', errors.desde?.message)} max={hoy} {...register('desde')} />
      </Campo>
      <Campo id="designar-resolucion" label={t('Resolución')} error={errors.referenciaResolucion?.message}>
        <Input {...campo('designar-resolucion', errors.referenciaResolucion?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('referenciaResolucion')} />
      </Campo>
      <Campo id="designar-capacitacion" label={dignidad === 'Secretario' ? t('Fecha de capacitación (opcional)') : t('Fecha de capacitación')} error={errors.fechaCapacitacion?.message}>
        <Fecha {...campo('designar-capacitacion', errors.fechaCapacitacion?.message)} max={hoy} {...register('fechaCapacitacion')} />
      </Campo>
    </DialogoFormulario>
  )
}

export function CeseDialog({ miembro, idMiembro, onCerrar, onGuardado }: Cierre & { miembro: Miembro; idMiembro: number }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaCese(miembro.vigenteDesde ?? miembro.fechaEleccion)),
    defaultValues: { fechaCese: hoy, causa: '' as never, detalle: '' },
  })
  const guardar = useEscrituraGobierno((v: Parameters<typeof cuerpoCese>[0]) => registrarCese(idMiembro, cuerpoCese(v, miembro.version)))

  return (
    <DialogoFormulario
      titulo={t('Registrar cese de {nombre}', { nombre: miembro.nombre })}
      descripcion={t('Si tiene suplente, asume el cargo por el tiempo que falta.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeGobierno}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: ({ avisos, asume }) => onGuardado({ avisos, asume, desde: v.fechaCese }) }))}
    >
      <Campo id="cese-fecha" label={t('Fecha de cese')} error={errors.fechaCese?.message}>
        <Fecha {...campo('cese-fecha', errors.fechaCese?.message)} max={hoy} {...register('fechaCese')} />
      </Campo>
      <Campo id="cese-causa" label={t('Causa')} error={errors.causa?.message}>
        <Seleccion {...campo('cese-causa', errors.causa?.message)} {...register('causa')}>
          <option value="">{t('Elige una opción.')}</option>
          {CAUSAS.map((valor) => <option key={valor} value={valor}>{t(NOMBRE_CAUSA[valor])}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="cese-detalle" label={t('Detalle (opcional)')} error={errors.detalle?.message}>
        <Textarea {...campo('cese-detalle', errors.detalle?.message)} rows={2} maxLength={300} {...register('detalle')} />
      </Campo>
    </DialogoFormulario>
  )
}

/** Confirma una anulación con su motivo y devuelve el foco a quien abrió la ventana. */
export function ConfirmarAnulacion({ descripcion, procesando, onCerrar, onConfirmar }: { descripcion: string; procesando: boolean; onCerrar: () => void; onConfirmar: (motivo: string) => void }) {
  const t = useTranslate()
  const [origen] = useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null))
  return (
    <DialogoConfirmacion
      abierto
      onAbiertoChange={(abierto) => !abierto && onCerrar()}
      titulo={t('Anular registro')}
      descripcion={descripcion}
      textoConfirmar={t('Anular')}
      destructiva
      motivo={{ obligatorio: true, minimo: 10, maximo: 300 }}
      procesando={procesando}
      onRestaurarFoco={() => { if (origen?.isConnected) origen.focus() }}
      onConfirmar={(motivo = '') => onConfirmar(motivo)}
    />
  )
}

/** Solo cambia la vista al terminar: el rechazo se resuelve fuera de la ventana (otra designación, otro registro). */
export function AnularDialog({ miembro, idMiembro, onCerrar, onGuardado }: Cierre & { miembro: Miembro; idMiembro: number }) {
  const t = useTranslate()
  const explicacion = t('El registro de {nombre} deja de contar para los períodos, las vacantes y los avisos. No se puede deshacer y queda en la bitácora.', { nombre: miembro.nombre })
  const anular = useEscrituraGobierno((motivo: string) => anularMiembro(idMiembro, { motivo, version: miembro.version }))

  return (
    <ConfirmarAnulacion
      descripcion={miembro.asumio ? `${explicacion} ${t('Quien dejó el cargo vuelve a su puesto y esta persona vuelve a ser suplente.')}` : explicacion}
      procesando={anular.isPending}
      onCerrar={onCerrar}
      onConfirmar={(motivo) => anular.mutate(motivo, { onSuccess: ({ avisos }) => onGuardado({ avisos }), onError: (rechazo) => onGuardado({ rechazo }) })}
    />
  )
}

/** El secretario que no es vocal solo tiene su designación: el cese es su fecha de fin. */
export function CeseSecretarioDialog({ miembro, idDignidad, onCerrar, onGuardado }: Cierre & { miembro: Miembro; idDignidad: number }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaCeseDignidad(miembro.fechaEleccion)), defaultValues: { hasta: hoy },
  })
  const guardar = useEscrituraGobierno((hasta: string) => cesarDignidad(idDignidad, { hasta, version: miembro.version }))

  return (
    <DialogoFormulario
      titulo={t('Registrar cese de {nombre}', { nombre: miembro.nombre })}
      descripcion={t('Deja de ser secretario en la fecha indicada.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeGobierno}
      onSubmit={handleSubmit((v) => guardar.mutate(v.hasta, { onSuccess: ({ avisos }) => onGuardado({ avisos, desde: v.hasta }) }))}
    >
      <Campo id="cese-hasta" label={t('Fecha de cese')} error={errors.hasta?.message}>
        <Fecha {...campo('cese-hasta', errors.hasta?.message)} max={hoy} {...register('hasta')} />
      </Campo>
    </DialogoFormulario>
  )
}
