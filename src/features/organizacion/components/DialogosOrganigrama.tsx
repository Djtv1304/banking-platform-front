import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { cerrarOcupacion, crearCargo, crearOcupacion, crearUnidad, editarCargo, editarUnidad, solicitarEncargo } from '@/features/organizacion/api/organigrama.api'
import type { Cargo, Ocupante, Unidad } from '@/features/organizacion/api/organigrama.contract'
import { inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { Campo, DialogoFormulario, Fecha, Seleccion, SelectorPersona } from '@/features/organizacion/components/FormularioOrganigrama'
import { useEscrituraOrganigrama } from '@/features/organizacion/hooks/useOrganigrama'
import { campo, esquemaCargo, esquemaCierre, esquemaEncargo, esquemaOcupacion, esquemaUnidad, superioresPosibles } from '@/features/organizacion/lib/organigrama'
import { useTranslate } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'
import { Input, Textarea } from '@/shared/ui'

interface Cierre {
  onCerrar: () => void
  /** Lo que se guardó deja de verse a la fecha consultada si empieza después: la página se mueve a `desde`. */
  onGuardado: (desde?: string) => void
}

export function UnidadDialog({ unidad, unidades, onCerrar, onGuardado }: Cierre & { unidad: Unidad | null; unidades: Unidad[] }) {
  const t = useTranslate()
  const alta = unidad === null
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaUnidad(alta)),
    defaultValues: { codigo: unidad?.codigo ?? '', nombre: unidad?.nombre ?? '', idUnidadSuperior: String(unidad?.idUnidadSuperior ?? ''), estado: unidad?.estado ?? 'A' },
  })
  const estado = useWatch({ control, name: 'estado' })
  const avisoInactiva = estado === 'I' ? t('Una unidad inactiva deja de mostrarse en el organigrama y no se puede reactivar desde la interfaz.') : undefined
  const opciones = superioresPosibles(unidades, unidad?.idUnidad ?? null)
  // La superior inactiva no llega en el organigrama: se conserva para no borrarla al guardar
  const actual = unidad?.idUnidadSuperior
  const oculta = actual != null && !unidades.some((u) => u.idUnidad === actual)
  const guardar = useEscrituraOrganigrama((v: { codigo: string; nombre: string; idUnidadSuperior: string; estado: 'A' | 'I' }) => {
    const cambio = { nombre: v.nombre, idUnidadSuperior: v.idUnidadSuperior ? Number(v.idUnidadSuperior) : null, estado: v.estado }
    return alta ? crearUnidad({ codigo: v.codigo, ...cambio }) : editarUnidad(unidad.idUnidad, cambio)
  })

  return (
    <DialogoFormulario
      titulo={alta ? t('Nueva unidad') : t('Editar unidad {codigo}', { codigo: unidad.codigo })}
      descripcion={t('La unidad superior define su lugar en la jerarquía.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: () => onGuardado() }))}
    >
      {alta && <Campo id="unidad-codigo" label={t('Código')} error={errors.codigo?.message}>
        <Input {...campo('unidad-codigo', errors.codigo?.message)} className={`${inputClassName} uppercase`} maxLength={20} autoComplete="off" {...register('codigo')} />
      </Campo>}
      <Campo id="unidad-nombre" label={t('Nombre')} error={errors.nombre?.message}>
        <Input {...campo('unidad-nombre', errors.nombre?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('nombre')} />
      </Campo>
      <Campo id="unidad-superior" label={t('Unidad superior')}>
        <Seleccion id="unidad-superior" {...register('idUnidadSuperior')}>
          <option value="">{t('Sin unidad superior')}</option>
          {oculta && <option value={actual}>{t('Unidad inactiva')}</option>}
          {opciones.map((u) => <option key={u.idUnidad} value={u.idUnidad}>{u.nombre}</option>)}
        </Seleccion>
      </Campo>
      {!alta && <Campo id="unidad-estado" label={t('Estado')} ayuda={avisoInactiva}>
        <Seleccion {...campo('unidad-estado', undefined, avisoInactiva)} {...register('estado')}>
          <option value="A">{t('Activa')}</option>
          <option value="I">{t('Inactiva')}</option>
        </Seleccion>
      </Campo>}
    </DialogoFormulario>
  )
}

export function CargoDialog({ cargo, idUnidad, unidades, cargos, onCerrar, onGuardado }: Cierre & { cargo: Cargo | null; idUnidad?: number; unidades: Unidad[]; cargos: Cargo[] }) {
  const t = useTranslate()
  const alta = cargo === null
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaCargo(alta)),
    defaultValues: {
      codigo: cargo?.codigo ?? '', nombre: cargo?.nombre ?? '', idUnidad: String(cargo?.idUnidad ?? idUnidad ?? ''),
      funciones: cargo?.funciones ?? '', responsabilidades: cargo?.responsabilidades ?? '', perfilRequerido: cargo?.perfilRequerido ?? '',
      esCritico: cargo?.esCritico ?? false, idCargoSubrogante: String(cargo?.idCargoSubrogante ?? ''),
      vigenciaDesde: cargo?.vigenciaDesde ?? fechaEcuador(), vigenciaHasta: cargo?.vigenciaHasta ?? '',
    },
  })
  const critico = useWatch({ control, name: 'esCritico' })
  const subrogantes = cargos.filter((c) => c.idCargo !== cargo?.idCargo)
  const actual = cargo?.idCargoSubrogante
  const unidadOculta = cargo && !unidades.some((u) => u.idUnidad === cargo.idUnidad)
  const guardar = useEscrituraOrganigrama((v: ReturnType<ReturnType<typeof esquemaCargo>['parse']>) => {
    const cambio = {
      idUnidad: Number(v.idUnidad), nombre: v.nombre, funciones: v.funciones, responsabilidades: v.responsabilidades,
      perfilRequerido: v.perfilRequerido, esCritico: v.esCritico, idCargoSubrogante: v.idCargoSubrogante ? Number(v.idCargoSubrogante) : null,
      vigenciaDesde: v.vigenciaDesde, vigenciaHasta: v.vigenciaHasta || null,
    }
    return alta ? crearCargo({ codigo: v.codigo, ...cambio }) : editarCargo(cargo.idCargo, cambio)
  })
  const textos = [['funciones', t('Funciones')], ['responsabilidades', t('Responsabilidades')], ['perfilRequerido', t('Perfil requerido')]] as const

  return (
    <DialogoFormulario
      titulo={alta ? t('Nuevo cargo') : t('Editar cargo {codigo}', { codigo: cargo.codigo })}
      descripcion={t('El cargo pertenece a una unidad y rige en las fechas indicadas.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: () => onGuardado(v.vigenciaDesde) }))}
    >
      {alta && <Campo id="cargo-codigo" label={t('Código')} error={errors.codigo?.message}>
        <Input {...campo('cargo-codigo', errors.codigo?.message)} className={`${inputClassName} uppercase`} maxLength={20} autoComplete="off" {...register('codigo')} />
      </Campo>}
      <Campo id="cargo-nombre" label={t('Nombre')} error={errors.nombre?.message}>
        <Input {...campo('cargo-nombre', errors.nombre?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('nombre')} />
      </Campo>
      <Campo id="cargo-unidad" label={t('Unidad')} error={errors.idUnidad?.message}>
        <Seleccion {...campo('cargo-unidad', errors.idUnidad?.message)} {...register('idUnidad')}>
          <option value="">{t('Elige la unidad')}</option>
          {unidadOculta && <option value={cargo.idUnidad}>{t('Unidad inactiva')}</option>}
          {unidades.map((u) => <option key={u.idUnidad} value={u.idUnidad}>{u.nombre}</option>)}
        </Seleccion>
      </Campo>
      {textos.map(([nombre, label]) => <Campo key={nombre} id={`cargo-${nombre}`} label={label} error={errors[nombre]?.message}>
        <Textarea {...campo(`cargo-${nombre}`, errors[nombre]?.message)} rows={2} maxLength={2000} {...register(nombre)} />
      </Campo>)}
      <label className="flex items-center gap-2 text-sm font-semibold text-heading">
        <input type="checkbox" className="size-4" {...register('esCritico')} />
        {t('Puesto crítico')}
      </label>
      <Campo id="cargo-subrogante" label={critico ? t('Cargo subrogante') : t('Cargo subrogante (opcional)')} error={errors.idCargoSubrogante?.message}>
        <Seleccion {...campo('cargo-subrogante', errors.idCargoSubrogante?.message)} {...register('idCargoSubrogante')}>
          <option value="">{t('Sin subrogante')}</option>
          {actual != null && !subrogantes.some((c) => c.idCargo === actual) && <option value={actual}>{t('Cargo no vigente en la fecha consultada')}</option>}
          {subrogantes.map((c) => <option key={c.idCargo} value={c.idCargo}>{c.nombre}</option>)}
        </Seleccion>
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="cargo-desde" label={t('Vigente desde')} error={errors.vigenciaDesde?.message}>
          <Fecha {...campo('cargo-desde', errors.vigenciaDesde?.message)} {...register('vigenciaDesde')} />
        </Campo>
        <Campo id="cargo-hasta" label={t('Vigente hasta (opcional)')} error={errors.vigenciaHasta?.message}>
          <Fecha {...campo('cargo-hasta', errors.vigenciaHasta?.message)} {...register('vigenciaHasta')} />
        </Campo>
      </div>
    </DialogoFormulario>
  )
}

export function OcupacionDialog({ cargo, onCerrar, onGuardado }: Cierre & { cargo: Cargo }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaOcupacion),
    defaultValues: { usuarioId: '', desde: cargo.vigenciaDesde > hoy ? cargo.vigenciaDesde : hoy, hasta: cargo.vigenciaHasta ?? '' },
  })
  const guardar = useEscrituraOrganigrama((v: { usuarioId: string; desde: string; hasta: string }) =>
    crearOcupacion({ idCargo: cargo.idCargo, usuarioId: Number(v.usuarioId), desde: v.desde, hasta: v.hasta || null }))

  return (
    <DialogoFormulario
      titulo={t('Asignar persona a {cargo}', { cargo: cargo.nombre })}
      descripcion={t('Cada persona ocupa un solo cargo a la vez.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: () => onGuardado(v.desde) }))}
    >
      <Controller control={control} name="usuarioId" render={({ field }) =>
        <SelectorPersona id="ocupacion-persona" label={t('Persona')} selectRef={field.ref} valor={field.value} onCambiar={field.onChange} error={errors.usuarioId?.message} />} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="ocupacion-desde" label={t('Desde')} error={errors.desde?.message}>
          <Fecha {...campo('ocupacion-desde', errors.desde?.message)} {...register('desde')} />
        </Campo>
        <Campo id="ocupacion-hasta" label={t('Hasta (opcional)')} error={errors.hasta?.message}>
          <Fecha {...campo('ocupacion-hasta', errors.hasta?.message)} {...register('hasta')} />
        </Campo>
      </div>
    </DialogoFormulario>
  )
}

export function CierreOcupacionDialog({ ocupante, onCerrar, onGuardado }: Cierre & { ocupante: Ocupante }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaCierre(ocupante.desde, ocupante.hasta)),
    defaultValues: { hasta: ocupante.hasta ?? (ocupante.desde > hoy ? ocupante.desde : hoy) },
  })
  const guardar = useEscrituraOrganigrama((hasta: string) => cerrarOcupacion(ocupante.idOcupacion, hasta))

  return (
    <DialogoFormulario
      titulo={t('Cerrar ocupación de {nombre}', { nombre: ocupante.nombre })}
      descripcion={t('La persona ocupa el cargo hasta la fecha indicada, incluida.')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error}
      onSubmit={handleSubmit((v) => guardar.mutate(v.hasta, { onSuccess: () => onGuardado() }))}
    >
      <Campo id="cierre-hasta" label={t('Hasta')} error={errors.hasta?.message}>
        <Fecha {...campo('cierre-hasta', errors.hasta?.message)} {...register('hasta')} />
      </Campo>
    </DialogoFormulario>
  )
}

export function EncargoDialog({ onCerrar, onSolicitado }: Pick<Cierre, 'onCerrar'> & { onSolicitado: (idSolicitud: number) => void }) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaEncargo(hoy)),
    defaultValues: { idDelegante: '', idSustituto: '', desde: '', hasta: '', motivo: '' },
  })
  const guardar = useEscrituraOrganigrama((v: { idDelegante: string; idSustituto: string; desde: string; hasta: string; motivo: string }) =>
    solicitarEncargo({ ...v, idDelegante: Number(v.idDelegante), idSustituto: Number(v.idSustituto) }))

  return (
    <DialogoFormulario
      titulo={t('Nuevo encargo temporal')}
      descripcion={t('Otro administrador debe aprobarlo. El reemplazo decide las aprobaciones del titular, con su propia identidad, solo entre las dos fechas (máximo 90 días).')}
      onCerrar={onCerrar} guardando={guardar.isPending} error={guardar.error}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: ({ idSolicitud }) => onSolicitado(idSolicitud) }))}
    >
      <Controller control={control} name="idDelegante" render={({ field }) =>
        <SelectorPersona id="encargo-titular" label={t('Titular ausente')} selectRef={field.ref} valor={field.value} onCambiar={field.onChange} error={errors.idDelegante?.message} />} />
      <Controller control={control} name="idSustituto" render={({ field }) =>
        <SelectorPersona id="encargo-reemplazo" label={t('Reemplazo')} selectRef={field.ref} valor={field.value} onCambiar={field.onChange} error={errors.idSustituto?.message} />} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="encargo-desde" label={t('Desde')} error={errors.desde?.message}>
          <Fecha {...campo('encargo-desde', errors.desde?.message)} min={hoy} {...register('desde')} />
        </Campo>
        <Campo id="encargo-hasta" label={t('Hasta')} error={errors.hasta?.message}>
          <Fecha {...campo('encargo-hasta', errors.hasta?.message)} min={hoy} {...register('hasta')} />
        </Campo>
      </div>
      <Campo id="encargo-motivo" label={t('Motivo')} error={errors.motivo?.message}>
        <Textarea {...campo('encargo-motivo', errors.motivo?.message)} rows={2} maxLength={300} {...register('motivo')} />
      </Campo>
    </DialogoFormulario>
  )
}
