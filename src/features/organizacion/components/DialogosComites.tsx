import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { SelectorCliente } from '@/features/notificaciones'
import { agregarIntegrante, anularIntegrante, crearComite, registrarSalida } from '@/features/organizacion/api/comites.api'
import {
  CARGOS_INCOMPATIBLES, PUESTOS_COMITE, TIPOS_COMITE, type AvisoComite, type Comites, type Integrante, type IntegranteAlta,
} from '@/features/organizacion/api/comites.contract'
import { inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { ConfirmarAnulacion } from '@/features/organizacion/components/DialogosGobierno'
import { Campo, DialogoFormulario, Fecha, Seleccion } from '@/features/organizacion/components/FormularioOrganigrama'
import { PreguntasImpedimentos } from '@/features/organizacion/components/PreguntasImpedimentos'
import { SelectorPersonal } from '@/features/organizacion/components/SelectorPersonal'
import { usePreguntas } from '@/features/organizacion/hooks/useExpediente'
import { useEscrituraGobierno } from '@/features/organizacion/hooks/useGobierno'
import {
  admiteAnios, admiteFin, calidadesDe, cuerpoComite, cuerpoIntegrante, esquemaComite, esquemaIntegrante, esquemaSalida, FUNCIONES_DE, mensajeComite,
  NOMBRE_CALIDAD, NOMBRE_COMITE, NOMBRE_FUNCION, NOMBRE_INCOMPATIBLE, soloCliente,
} from '@/features/organizacion/lib/comites'
import type { Respuestas } from '@/features/organizacion/lib/expediente'
import { campo } from '@/features/organizacion/lib/organigrama'
import { useTranslate } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'
import { ErrorApi, Input, Textarea } from '@/shared/ui'

export interface GuardadoComite {
  avisos?: AvisoComite[]
  /** Una anulación rechazada: se explica en la sección */
  rechazo?: unknown
  /** Primer día en que se ve lo guardado */
  desde?: string
}
interface Cierre {
  onCerrar: () => void
  onGuardado: (guardado: GuardadoComite) => void
}

export function ComiteDialog({ onCerrar, onGuardado }: Cierre) {
  const t = useTranslate()
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaComite),
    defaultValues: { tipo: '' as never, nombre: '', aniosPeriodo: '', incompatibles: [] as never[] },
  })
  const tipo: string = useWatch({ control, name: 'tipo' }) ?? ''
  const guardar = useEscrituraGobierno(crearComite)

  return (
    <DialogoFormulario
      titulo={t('Nuevo comité')}
      descripcion={t('Solo puede haber un comité activo de cada tipo, salvo las comisiones especiales.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeComite}
      onSubmit={handleSubmit((v) => guardar.mutate(cuerpoComite(v), { onSuccess: () => onGuardado({}) }))}
    >
      <Campo id="comite-tipo" label={t('Tipo')} error={errors.tipo?.message}>
        <Seleccion {...campo('comite-tipo', errors.tipo?.message)} {...register('tipo')}>
          <option value="">{t('Elige una opción.')}</option>
          {TIPOS_COMITE.map((valor) => <option key={valor} value={valor}>{t(NOMBRE_COMITE[valor])}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="comite-nombre" label={t('Nombre')} error={errors.nombre?.message}>
        <Input {...campo('comite-nombre', errors.nombre?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('nombre')} />
      </Campo>
      {admiteAnios(tipo) && <Campo id="comite-anios" label={tipo === 'Elecciones' ? t('Años del período') : t('Años del período (opcional)')} error={errors.aniosPeriodo?.message}>
        <Input {...campo('comite-anios', errors.aniosPeriodo?.message)} className={inputClassName} inputMode="numeric" maxLength={1} autoComplete="off" {...register('aniosPeriodo')} />
      </Campo>}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-heading">{t('Cargos incompatibles (opcional)')}</legend>
        {CARGOS_INCOMPATIBLES.map((valor) => <label key={valor} className="flex items-center gap-2 text-sm text-heading">
          <input type="checkbox" className="size-4" value={valor} {...register('incompatibles')} />
          {t(NOMBRE_INCOMPATIBLE[valor])}
        </label>)}
      </fieldset>
    </DialogoFormulario>
  )
}

export function IntegranteDialog({ comites, onCerrar, onGuardado }: Cierre & { comites: Comites }) {
  const t = useTranslate()
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaIntegrante),
    defaultValues: {
      idComite: '', funcion: '' as never, calidad: 'Titular' as const, idTitular: '', origen: '' as const, idCliente: '', idUsuario: '', puesto: '' as const,
      desde: fechaEcuador(), hasta: '', referenciaResolucion: '', respuestas: {} as Respuestas,
    },
  })
  const v = useWatch({ control })
  const comite = comites.comites.find((c) => String(c.idComite) === v.idComite)
  const funcion = v.funcion ?? ''
  const calidades = calidadesDe(comite?.tipo, funcion)
  const conTitular = v.calidad !== 'Titular'
  const origen = soloCliente(funcion) ? 'cliente' : v.origen
  const titulares = comites.integrantes.filter((i) => i.idComite === comite?.idComite && i.funcion === funcion && i.calidad === 'Titular' && i.fechaCese === null)
  const guardar = useEscrituraGobierno(({ idComite, cuerpo }: { idComite: number; cuerpo: IntegranteAlta }) => agregarIntegrante(idComite, cuerpo), 0)
  const preguntas = usePreguntas(comite && funcion ? { tipoComite: comite.tipo } : null)
  // Lo elegido para otro comité, función o tipo de persona ya no vale
  const limpiarPersona = () => { setValue('idCliente', ''); setValue('idUsuario', ''); setValue('respuestas', {}) }
  const limpiar = () => { setValue('calidad', 'Titular'); setValue('idTitular', ''); setValue('origen', ''); limpiarPersona() }
  // Los buscadores guardan su propia selección: se montan de nuevo cuando deja de valer
  const claveSelector = `${v.idComite}-${funcion}`

  return (
    <DialogoFormulario
      titulo={t('Añadir integrante')}
      descripcion={t('Al guardar se comprueba que la persona pueda ocupar la función.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeComite}
      onSubmit={handleSubmit((datos) => {
        const destino = comites.comites.find((c) => String(c.idComite) === datos.idComite)
        const declarado = destino && preguntas.preparar(datos.respuestas)
        if (!destino || !declarado) return
        guardar.mutate({ idComite: destino.idComite, cuerpo: { ...cuerpoIntegrante(datos, destino.tipo), ...declarado } }, {
          onSuccess: ({ avisos }) => onGuardado({ avisos, desde: datos.desde }),
        })
      })}
    >
      <Campo id="integrante-comite" label={t('Comité')} error={errors.idComite?.message}>
        <Seleccion {...campo('integrante-comite', errors.idComite?.message)} {...register('idComite', { onChange: () => { setValue('funcion', '' as never); limpiar() } })}>
          <option value="">{t('Elige una opción.')}</option>
          {comites.comites.map((c) => <option key={c.idComite} value={c.idComite}>{c.nombre}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="integrante-funcion" label={t('Función')} error={errors.funcion?.message}>
        <Seleccion {...campo('integrante-funcion', errors.funcion?.message)} disabled={!comite} {...register('funcion', { onChange: limpiar })}>
          <option value="">{t('Elige una opción.')}</option>
          {comite && FUNCIONES_DE[comite.tipo].map((valor) => <option key={valor} value={valor}>{t(NOMBRE_FUNCION[valor])}</option>)}
        </Seleccion>
      </Campo>
      {calidades.length > 1 && <Campo id="integrante-calidad" label={t('Calidad')}>
        <Seleccion id="integrante-calidad" {...register('calidad', { onChange: () => { setValue('idTitular', ''); setValue('puesto', '') } })}>
          {calidades.map((valor) => <option key={valor} value={valor}>{t(NOMBRE_CALIDAD[valor])}</option>)}
        </Seleccion>
      </Campo>}
      {conTitular && <Campo id="integrante-titular" label={t('Suplente o delegado de')} error={errors.idTitular?.message}>
        <Seleccion {...campo('integrante-titular', errors.idTitular?.message)} {...register('idTitular')}>
          <option value="">{t('Elige una persona')}</option>
          {titulares.map((i) => <option key={i.idIntegrante} value={i.idIntegrante}>{i.nombre ?? t('Sin nombre disponible')}</option>)}
        </Seleccion>
      </Campo>}
      {!soloCliente(funcion) && <Campo id="integrante-origen" label={t('Tipo de persona')} error={errors.origen?.message}>
        <Seleccion {...campo('integrante-origen', errors.origen?.message)} {...register('origen', { onChange: limpiarPersona })}>
          <option value="">{t('Elige una opción.')}</option>
          <option value="cliente">{t('Cliente')}</option>
          <option value="usuario">{t('Personal')}</option>
        </Seleccion>
      </Campo>}
      {origen === 'cliente' && <Campo id="integrante-cliente" label={t('Cliente')} error={errors.idCliente?.message}>
        <Controller control={control} name="idCliente" render={({ field }) => <SelectorCliente key={claveSelector} id="integrante-cliente" className={inputClassName} onChange={(valor) => { field.onChange(valor); setValue('respuestas', {}) }} />} />
      </Campo>}
      {origen === 'usuario' && <Campo id="integrante-personal" label={t('Personal')} error={errors.idUsuario?.message}>
        <Controller control={control} name="idUsuario" render={({ field }) => (
          <SelectorPersonal
            key={claveSelector} id="integrante-personal" onChange={(valor) => { field.onChange(valor); setValue('respuestas', {}) }}
            invalido={Boolean(errors.idUsuario)} descripcionError={errors.idUsuario ? 'integrante-personal-error' : undefined}
          />
        )} />
      </Campo>}
      {!conTitular && <Campo id="integrante-puesto" label={t('Puesto (opcional)')}>
        <Seleccion id="integrante-puesto" {...register('puesto')}>
          <option value="">{t('Sin puesto')}</option>
          {PUESTOS_COMITE.map((valor) => <option key={valor} value={valor}>{t(valor)}</option>)}
        </Seleccion>
      </Campo>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="integrante-desde" label={t('Desde')} error={errors.desde?.message}>
          <Fecha {...campo('integrante-desde', errors.desde?.message)} max={fechaEcuador()} {...register('desde')} />
        </Campo>
        {admiteFin(comite?.tipo, funcion) && <Campo id="integrante-hasta" label={v.calidad === 'Delegado' ? t('Hasta') : t('Hasta (opcional)')} error={errors.hasta?.message}>
          <Fecha {...campo('integrante-hasta', errors.hasta?.message)} {...register('hasta')} />
        </Campo>}
      </div>
      <Campo id="integrante-resolucion" label={t('Resolución')} error={errors.referenciaResolucion?.message}>
        <Input {...campo('integrante-resolucion', errors.referenciaResolucion?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('referenciaResolucion')} />
      </Campo>
      {preguntas.error && <ErrorApi error={preguntas.error} reintentar={preguntas.reintentar} />}
      <Controller control={control} name="respuestas" render={({ field }) => <PreguntasImpedimentos codigos={preguntas.codigos} valor={field.value} onCambiar={field.onChange} errores={preguntas.errores} />} />
    </DialogoFormulario>
  )
}

export function SalidaDialog({ integrante, nombre, onCerrar, onGuardado }: Cierre & { integrante: Integrante; nombre: string }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaSalida(integrante.desde)), defaultValues: { fechaCese: hoy, motivo: '' },
  })
  const guardar = useEscrituraGobierno((v: { fechaCese: string; motivo: string }) => registrarSalida(integrante.idIntegrante, { ...v, version: integrante.version }))

  return (
    <DialogoFormulario
      titulo={t('Registrar salida de {nombre}', { nombre })}
      descripcion={t('Deja de integrar el comité en la fecha indicada.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error} mensajeDe={mensajeComite}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: ({ avisos }) => onGuardado({ avisos, desde: v.fechaCese }) }))}
    >
      <Campo id="salida-fecha" label={t('Fecha de salida')} error={errors.fechaCese?.message}>
        <Fecha {...campo('salida-fecha', errors.fechaCese?.message)} max={hoy} {...register('fechaCese')} />
      </Campo>
      <Campo id="salida-motivo" label={t('Motivo')} error={errors.motivo?.message}>
        <Textarea {...campo('salida-motivo', errors.motivo?.message)} rows={2} maxLength={300} {...register('motivo')} />
      </Campo>
    </DialogoFormulario>
  )
}

/** Solo cambia la vista al terminar: el rechazo se resuelve fuera de la ventana. */
export function AnularIntegranteDialog({ integrante, nombre, onCerrar, onGuardado }: Cierre & { integrante: Integrante; nombre: string }) {
  const t = useTranslate()
  const anular = useEscrituraGobierno((motivo: string) => anularIntegrante(integrante.idIntegrante, { motivo, version: integrante.version }))

  return (
    <ConfirmarAnulacion
      descripcion={t('El registro de {nombre} en el comité deja de contar. No se puede deshacer y queda en la bitácora.', { nombre })}
      procesando={anular.isPending}
      onCerrar={onCerrar}
      onConfirmar={(motivo) => anular.mutate(motivo, { onSuccess: () => onGuardado({}), onError: (rechazo) => onGuardado({ rechazo }) })}
    />
  )
}
