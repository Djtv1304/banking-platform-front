import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Save } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FechaInput, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, ErrorApi } from '@/shared/ui'
import { useCiudades, type Ciudad } from '@/features/catalogos'
import type { AgenciaDetalle } from '@/features/organizacion/api/agencias.contract'
import { CampoAgencia, inputClassName, selectClassName } from '@/features/organizacion/components/CampoAgencia'
import { CamposAdicionales } from '@/features/parametros/components/CamposAdicionales'
import { useActualizarAgencia, useAgenciaDetalle, useAgenciasAdmin, useCrearAgencia } from '@/features/organizacion/hooks/useAgenciasAdmin'
import {
  campoDelError,
  esquemaTipoAgencia,
  MAX_LONGITUD_CODIGO_AGENCIA,
  sinOpcionMatriz,
  problemaOficinaActiva,
  mensajeErrorAgencia,
  mensajeErrorAgenciaLocalizado,
  payloadCrear,
  payloadEdicion,
  valoresEdicion,
  VALORES_NUEVA,
  type AgenciaFormData,
  type AgenciaFormInput,
} from '@/features/organizacion/lib/agencia-form'
import type { AvisoAgencia } from '@/features/organizacion/lib/aviso-agencia'
import { a11yCampo, ETIQUETA_TIPO, TIPOS_AGENCIA } from '@/features/organizacion/lib/agencias'

const AYUDA_CODIGO = `Hasta ${MAX_LONGITUD_CODIGO_AGENCIA} letras, números o guiones.`

export type ModoAgencia = { tipo: 'crear' } | { tipo: 'editar'; agencia: AgenciaDetalle }

interface AgenciaFormDialogProps {
  /** null = cerrado */
  modo: ModoAgencia | null
  onCerrar: () => void
  /** Un número es la solicitud que queda pendiente de una segunda persona */
  onGuardado: (mensaje: AvisoAgencia | number) => void
  onRestaurarFoco: () => void
}

/** ORG-01 (alta) y ORG-02 (edición de datos). Las agencias son de Ecuador */
export function AgenciaFormDialog({ modo, onCerrar, onGuardado, onRestaurarFoco }: AgenciaFormDialogProps) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const ciudades = useCiudades('ECU')
  const agencias = useAgenciasAdmin()
  const editando = modo?.tipo === 'editar'
  const crear = useCrearAgencia()
  const actualizar = useActualizarAgencia()
  const guardando = editando ? actualizar.isPending : crear.isPending
  const cerrar = () => {
    crear.reset()
    actualizar.reset()
    onCerrar()
  }
  const detalle = useAgenciaDetalle(modo?.tipo === 'editar' ? modo.agencia.idAgencia : null)

  const contenido = (() => {
    if (!modo) return null
    if (agencias.isError) {
      return (
        <Aviso tono="error" error={agencias.error}>
          {t('No pudimos comprobar si ya existe una Matriz.')}
          <Button type="button" variant="outline" onClick={() => void agencias.refetch()} disabled={agencias.isFetching}>
            {t('Reintentar')}
          </Button>
        </Aviso>
      )
    }
    if (agencias.isPending) return <Cargando texto={t('Comprobando agencias…')} />
    if (ciudades.isError) return <ErrorApi error={ciudades.error} />
    if (editando && detalle.isError) return <Aviso tono="error" error={detalle.error}>{mensajeErrorAgenciaLocalizado(toApiError(detalle.error), tKnown)}</Aviso>
    if (ciudades.isPending) return <Cargando texto={t('Cargando ciudades…')} />
    if (editando && detalle.isPending) return <Cargando texto={t('Cargando la agencia…')} />
    return (
      <FormularioAgencia
        key={modo.tipo === 'editar' ? modo.agencia.idAgencia : 'nueva'}
        modo={modo}
        crear={crear}
        actualizar={actualizar}
        detalle={detalle.data ?? null}
        ciudades={ciudades.data}
        sinMatriz={sinOpcionMatriz(agencias.data, detalle.data?.tipoAgencia)}
        onCancelar={cerrar}
        onGuardado={(mensaje) => { crear.reset(); actualizar.reset(); onGuardado(mensaje) }}
      />
    )
  })()

  return (
    <Dialog open={modo !== null} onOpenChange={(abierto) => !abierto && !guardando && cerrar()}>
      <DialogContent showCloseButton={!guardando} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="max-h-[90dvh] gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {modo?.tipo === 'editar' ? t('Editar agencia {codigo}', { codigo: modo.agencia.codigo }) : t('Nueva agencia')}
          </DialogTitle>
          <DialogDescription>
            {editando
              ? t('Cambia solo lo que necesites. El ID de la agencia no cambia.')
              : t('La agencia se crea inactiva. El sistema asigna su ID automáticamente al guardar.')}
          </DialogDescription>
        </DialogHeader>
        {contenido}
        {modo?.tipo === 'editar' && detalle.data && (
          <CamposAdicionales key={modo.agencia.idAgencia} recurso="oficinas" idRecurso={modo.agencia.idAgencia} />
        )}
      </DialogContent>
    </Dialog>
  )
}

interface FormularioAgenciaProps {
  modo: ModoAgencia
  crear: ReturnType<typeof useCrearAgencia>
  actualizar: ReturnType<typeof useActualizarAgencia>
  /** Solo al editar: lo que devolvió GET /agencias/{id} */
  detalle: AgenciaDetalle | null
  ciudades: Ciudad[]
  sinMatriz: boolean
  onCancelar: () => void
  onGuardado: (mensaje: AvisoAgencia | number) => void
}

function FormularioAgencia({ modo, crear, actualizar, detalle, ciudades, sinMatriz, onCancelar, onGuardado }: FormularioAgenciaProps) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const editando = modo.tipo === 'editar'
  // Se calcula una vez al abrir: es la base para saber qué cambió
  const [inicial] = useState(() => (detalle ? valoresEdicion(detalle) : { ...VALORES_NUEVA, tipoAgencia: sinMatriz ? 'Sucursal' : '' }))
  const [sinCambios, setSinCambios] = useState(false)
  const [problema, setProblema] = useState<Message | null>(null)
  const mutacion = editando ? actualizar : crear

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<AgenciaFormInput, unknown, AgenciaFormData>({
    resolver: zodResolver(esquemaTipoAgencia(sinMatriz)),
    defaultValues: inicial,
  })
  const tipoElegido = useWatch({ control, name: 'tipoAgencia' })
  const activa = detalle?.estado === 'A'
  const cambiaTipoActiva = activa && tipoElegido !== inicial.tipoAgencia

  // Si el error del backend corresponde a un campo, se muestra junto a él
  const errorApi = mutacion.error ? toApiError(mutacion.error) : null
  const errorGeneral = errorApi && !campoDelError(errorApi) ? mensajeErrorAgenciaLocalizado(errorApi, tKnown) : null
  const alFallar = (error: unknown) => {
    const apiError = toApiError(error)
    const campo = campoDelError(apiError)
    if (campo) setError(campo, { type: 'server', message: mensajeErrorAgencia(apiError) }, { shouldFocus: true })
  }

  const guardar = (datos: AgenciaFormData) => {
    setSinCambios(false)
    setProblema(null)
    if (modo.tipo === 'crear') {
      crear.mutate(payloadCrear(datos), {
        onSuccess: (agencia) => onGuardado({ tipo: 'creada', codigo: agencia.codigo, id: agencia.idAgencia }),
        onError: alFallar,
      })
      return
    }
    const body = payloadEdicion(inicial, datos)
    if (Object.keys(body).length === 0) {
      setSinCambios(true)
      return
    }
    const impedimento = activa ? problemaOficinaActiva(body, datos.motivo) : null
    if (impedimento) {
      setProblema(impedimento)
      return
    }
    actualizar.mutate(
      { idAgencia: modo.agencia.idAgencia, body: cambiaTipoActiva ? { ...body, motivo: datos.motivo } : body },
      { onSuccess: (resultado) => onGuardado('idSolicitud' in resultado ? resultado.idSolicitud : { tipo: 'editada', codigo: resultado.codigo, id: resultado.idAgencia }), onError: alFallar },
    )
  }

  const opcional = editando ? t('Opcional. Si lo vacías, se borra.') : t('Opcional.')
  const paraActivar = t('Necesario para activar la oficina (salvo la Matriz).')

  const campoTexto = (name: 'codigoSeps' | 'responsable' | 'resolucionApertura' | 'permisoFuncionamiento', id: string, etiqueta: string, max: number, ayuda: string) => {
    const error = errors[name]?.message
    return (
      <CampoAgencia id={id} label={etiqueta} error={error ? tKnown(error) : undefined} ayuda={ayuda}>
        <Input id={id} autoComplete="off" maxLength={max} className={inputClassName} {...a11yCampo(id, error, ayuda)} {...register(name)} />
      </CampoAgencia>
    )
  }

  return (
    <form onSubmit={handleSubmit(guardar)} noValidate className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoAgencia id="agencia-codigo" label={t('Código')} error={errors.codigo?.type === 'server' && errorApi ? mensajeErrorAgenciaLocalizado(errorApi, tKnown) : errors.codigo?.message ? tKnown(errors.codigo.message) : undefined} ayuda={tKnown(AYUDA_CODIGO)}>
          <Input
            id="agencia-codigo"
            autoComplete="off"
            maxLength={MAX_LONGITUD_CODIGO_AGENCIA}
            className={`${inputClassName} uppercase`}
            {...a11yCampo('agencia-codigo', errors.codigo?.message, AYUDA_CODIGO)}
            {...register('codigo')}
          />
        </CampoAgencia>
        <CampoAgencia id="agencia-tipo" label={t('Tipo')} error={errors.tipoAgencia?.type === 'server' && errorApi ? mensajeErrorAgenciaLocalizado(errorApi, tKnown) : errors.tipoAgencia?.message ? tKnown(errors.tipoAgencia.message) : undefined}>
          <Controller
            control={control}
            name="tipoAgencia"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="agencia-tipo" ref={field.ref} onBlur={field.onBlur} className={selectClassName} {...a11yCampo('agencia-tipo', errors.tipoAgencia?.message)}>
                  <SelectValue placeholder={t('Elige el tipo')} />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_AGENCIA.filter((tipo) => tipo !== 'Matriz' || !sinMatriz).map((tipo) => (
                    <SelectItem key={tipo} value={tipo}>{t(ETIQUETA_TIPO[tipo] as Message)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {sinMatriz && <p className="text-sm text-muted-foreground">{t('Ya existe una Matriz: no puede haber otra.')}</p>}
        </CampoAgencia>
        <CampoAgencia id="agencia-ciudad" label={t('Ciudad')} error={errors.idCiudad?.type === 'server' && errorApi ? mensajeErrorAgenciaLocalizado(errorApi, tKnown) : errors.idCiudad?.message ? tKnown(errors.idCiudad.message) : undefined}>
          <Controller
            control={control}
            name="idCiudad"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="agencia-ciudad"
                  onBlur={field.onBlur}
                  className={selectClassName}
                  {...a11yCampo('agencia-ciudad', errors.idCiudad?.message)}
                >
                  <SelectValue placeholder={t('Elige la ciudad')} />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-72">
                  {ciudades.map((ciudad) => (
                    <SelectItem key={ciudad.idCiudad} value={String(ciudad.idCiudad)}>
                      {ciudad.nombre} ({ciudad.provincia})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </CampoAgencia>
        <CampoAgencia id="agencia-telefono" label={t('Teléfono')} error={errors.telefono?.type === 'server' && errorApi ? mensajeErrorAgenciaLocalizado(errorApi, tKnown) : errors.telefono?.message ? tKnown(errors.telefono.message) : undefined} ayuda={opcional}>
          <Input
            id="agencia-telefono"
            type="tel"
            autoComplete="off"
            maxLength={15}
            className={inputClassName}
            {...a11yCampo('agencia-telefono', errors.telefono?.message, opcional)}
            {...register('telefono')}
          />
        </CampoAgencia>
        <div className="sm:col-span-2">
          <CampoAgencia id="agencia-direccion" label={t('Dirección')} error={errors.direccion?.type === 'server' && errorApi ? mensajeErrorAgenciaLocalizado(errorApi, tKnown) : errors.direccion?.message ? tKnown(errors.direccion.message) : undefined} ayuda={opcional}>
            <Input
              id="agencia-direccion"
              autoComplete="off"
              maxLength={250}
              className={inputClassName}
              {...a11yCampo('agencia-direccion', errors.direccion?.message, opcional)}
              {...register('direccion')}
            />
          </CampoAgencia>
        </div>
        {campoTexto('codigoSeps', 'agencia-codigo-seps', t('Código SEPS'), 20, opcional)}
        {campoTexto('responsable', 'agencia-responsable', t('Responsable'), 150, opcional)}
        {campoTexto('resolucionApertura', 'agencia-resolucion', t('Resolución del Consejo (apertura)'), 100, paraActivar)}
        {campoTexto('permisoFuncionamiento', 'agencia-permiso', t('Permiso de funcionamiento'), 100, paraActivar)}
        <div className="sm:col-span-2">
          <Controller
            control={control}
            name="fechaInformeAsambleaApertura"
            render={({ field }) => (
              <FechaInput
                id="agencia-informe-apertura" label={t('Informe a la Asamblea (apertura)')} value={field.value} onChange={field.onChange}
                onBlur={field.onBlur} inputRef={field.ref} inputClassName={inputClassName}
                invalid={!!errors.fechaInformeAsambleaApertura}
                errorId={errors.fechaInformeAsambleaApertura ? 'agencia-informe-apertura-error' : undefined}
              />
            )}
          />
          {errors.fechaInformeAsambleaApertura?.message && <p id="agencia-informe-apertura-error" className="text-sm text-destructive">{tKnown(errors.fechaInformeAsambleaApertura.message)}</p>}
        </div>
        {cambiaTipoActiva && (
          <div className="sm:col-span-2">
            <CampoAgencia id="agencia-motivo-tipo" label={t('Motivo del cambio de tipo')} ayuda={t('El cambio queda pendiente hasta que otra persona lo apruebe.')}>
              <Input id="agencia-motivo-tipo" autoComplete="off" maxLength={300} className={inputClassName} aria-describedby="agencia-motivo-tipo-ayuda" {...register('motivo')} />
            </CampoAgencia>
          </div>
        )}
      </div>

      {problema && <Aviso tono="error">{t(problema)}</Aviso>}

      {sinCambios && <Aviso>{t('No cambiaste ningún dato: no hay nada que guardar.')}</Aviso>}
      {errorGeneral ? <Aviso tono="error" error={errorApi}>{errorGeneral}</Aviso> : <CodigoSoporte error={errorApi} />}

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} disabled={mutacion.isPending} className="rounded-lg px-4">
          {t('Cancelar')}
        </Button>
        <Button type="submit" size="lg" disabled={mutacion.isPending} className="rounded-lg px-4 font-semibold">
          {mutacion.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          {mutacion.isPending ? t('Guardando…') : editando ? t('Guardar cambios') : t('Crear agencia')}
        </Button>
      </DialogFooter>
    </form>
  )
}
