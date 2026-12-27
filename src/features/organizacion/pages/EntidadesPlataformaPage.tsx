import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Blocks, LoaderCircle, Pencil, Plus, RefreshCw, Save } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi, Input, InsigniaEstado, Label, TablaPaginada, type ColumnaTabla } from '@/shared/ui'
import { ModulosEntidadDialog } from '@/features/organizacion/components/ModulosEntidadDialog'
import {
  PLATAFORMA_ENTIDADES_KEY,
  ID_ENTIDAD_PRINCIPAL,
  cambiosEntidadPlataforma,
  crearOrganizacionEntidad,
  editarEntidadPlataforma,
  entidadPlataformaFormSchema,
  listarEntidades,
  registrarEntidad,
  type EntidadPlataforma,
  type EntidadPlataformaForm,
} from '@/features/organizacion/api/plataforma-entidades'

/** Códigos del backend con texto propio; los demás muestran el mensaje de la API */
const ERRORES = {
  RUC_DUPLICADO: 'Ya existe una entidad con ese RUC.',
  ACTIVACION_NO_DISPONIBLE: 'Todavía no se pueden activar entidades adicionales.',
  ENTIDAD_PRINCIPAL: 'La entidad principal no se puede desactivar.',
  ORGANIZACION_PENDIENTE: 'No se pudo crear la organización en WorkOS. Intente de nuevo.',
} as const

function ErrorEntidad({ error }: { error: unknown }) {
  const t = useTranslate()
  const { code } = toApiError(error)
  return <ErrorApi error={error} mensaje={code in ERRORES ? t(ERRORES[code as keyof typeof ERRORES]) : undefined} />
}

export function EntidadesPlataformaPage() {
  const t = useTranslate()
  const cliente = useQueryClient()
  const entidades = useQuery({ queryKey: PLATAFORMA_ENTIDADES_KEY, queryFn: ({ signal }) => listarEntidades(signal), retry: false })
  const actualizar = () => cliente.invalidateQueries({ queryKey: PLATAFORMA_ENTIDADES_KEY })
  const organizacion = useMutation({ mutationFn: crearOrganizacionEntidad, onSettled: actualizar })
  /** null = cerrado; 'nueva' = alta */
  const [formulario, setFormulario] = useState<EntidadPlataforma | 'nueva' | null>(null)
  const [aviso, setAviso] = useState<'guardada' | 'pendiente' | 'modulos' | null>(null)
  const [modulosDe, setModulosDe] = useState<EntidadPlataforma | null>(null)
  const disparador = useRef<HTMLElement | null>(null)

  const abrir = (valor: EntidadPlataforma | 'nueva') => {
    disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setAviso(null)
    organizacion.reset()
    setFormulario(valor)
  }

  const columnas: ColumnaTabla<EntidadPlataforma>[] = [
    { id: 'idEntidad', titulo: t('ID'), celda: (e) => e.idEntidad },
    { id: 'nombre', titulo: t('Nombre'), celda: (e) => e.nombre ?? t('Sin especificar') },
    { id: 'ruc', titulo: 'RUC', celda: (e) => e.ruc ?? t('Sin especificar') },
    { id: 'estado', titulo: t('Estado'), celda: (e) => <InsigniaEstado tono={e.estado === 'A' ? 'exito' : 'neutro'}>{e.estado === 'A' ? t('Activa') : t('Inactiva')}</InsigniaEstado> },
    {
      id: 'organizacion',
      titulo: t('Organización en WorkOS'),
      celda: (e) => e.organizacionPendiente
        ? <InsigniaEstado tono="advertencia">{t('Pendiente')}</InsigniaEstado>
        : <InsigniaEstado tono="exito">{t('Creada')}</InsigniaEstado>,
    },
    {
      id: 'acciones',
      titulo: t('Acciones'),
      celda: (e) => (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" aria-label={t('Editar entidad {id}', { id: e.idEntidad })} onClick={() => abrir(e)}>
            <Pencil aria-hidden />{t('Editar')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('Módulos de la entidad {id}', { id: e.idEntidad })}
            onClick={() => {
              disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
              setAviso(null)
              setModulosDe(e)
            }}
          >
            <Blocks aria-hidden />{t('Módulos')}
          </Button>
          {e.organizacionPendiente && e.idEntidad !== ID_ENTIDAD_PRINCIPAL && (
            <Button variant="outline" size="sm" disabled={organizacion.isPending} aria-label={t('Crear la organización de la entidad {id}', { id: e.idEntidad })} onClick={() => { setAviso(null); organizacion.mutate(e.idEntidad) }}>
              <RefreshCw aria-hidden />{t('Crear organización')}
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{t('Entidades')}</h1>
          <p className="mt-2 text-base text-muted-foreground">{t('Registra y administra las entidades de la plataforma.')}</p>
        </div>
        <Button size="lg" disabled={!entidades.isSuccess} onClick={() => abrir('nueva')} className="rounded-lg px-4 font-semibold">
          <Plus aria-hidden />{t('Nueva entidad')}
        </Button>
      </header>
      {aviso === 'guardada' && <Aviso>{t('Entidad guardada.')}</Aviso>}
      {aviso === 'pendiente' && <Aviso>{t('La entidad se guardó, pero su organización en WorkOS quedó pendiente. Puedes crearla desde la lista.')}</Aviso>}
      {aviso === 'modulos' && <Aviso>{t('Módulos guardados.')}</Aviso>}
      {organizacion.isError && <ErrorEntidad error={organizacion.error} />}
      <TablaPaginada
        etiqueta={t('Entidades')}
        columnas={columnas}
        filas={entidades.data ?? []}
        claveFila={(e) => e.idEntidad}
        estado={{ cargando: entidades.isPending, error: entidades.error, reintentar: () => void entidades.refetch(), vacio: { titulo: t('Todavía no hay entidades registradas.') } }}
      />
      {modulosDe && (
        <ModulosEntidadDialog
          idEntidad={modulosDe.idEntidad}
          onCerrar={() => setModulosDe(null)}
          onGuardados={() => { setModulosDe(null); setAviso('modulos') }}
          onRestaurarFoco={() => disparador.current?.focus()}
        />
      )}
      {formulario && (
        <DialogoEntidad
          entidad={formulario === 'nueva' ? null : formulario}
          onCerrar={() => setFormulario(null)}
          onGuardada={(guardada) => {
            setFormulario(null)
            setAviso(formulario === 'nueva' && guardada.organizacionPendiente ? 'pendiente' : 'guardada')
          }}
          onRestaurarFoco={() => disparador.current?.focus()}
          actualizar={actualizar}
        />
      )}
    </div>
  )
}

function DialogoEntidad({ entidad, onCerrar, onGuardada, onRestaurarFoco, actualizar }: {
  /** null = alta */
  entidad: EntidadPlataforma | null
  onCerrar: () => void
  onGuardada: (guardada: EntidadPlataforma) => void
  onRestaurarFoco: () => void
  actualizar: () => Promise<void>
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const guardar = useMutation({
    mutationFn: async (datos: EntidadPlataformaForm) => {
      if (!entidad) return registrarEntidad(datos)
      const cambios = cambiosEntidadPlataforma(entidad, datos)
      return Object.keys(cambios).length ? editarEntidadPlataforma(entidad.idEntidad, cambios) : entidad
    },
    onSuccess: onGuardada,
    onSettled: actualizar,
  })
  const { register, handleSubmit, formState: { errors } } = useForm<EntidadPlataformaForm>({
    resolver: zodResolver(entidadPlataformaFormSchema(entidad?.ruc)),
    defaultValues: { nombre: entidad?.nombre ?? '', ruc: entidad?.ruc ?? '', estado: entidad?.estado ?? 'I' },
  })
  const principal = entidad?.idEntidad === ID_ENTIDAD_PRINCIPAL

  const campo = (nombre: 'nombre' | 'ruc', etiqueta: string) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`entidad-${nombre}`}>{etiqueta}</Label>
      <Input
        id={`entidad-${nombre}`}
        autoComplete="off"
        inputMode={nombre === 'ruc' ? 'numeric' : undefined}
        aria-invalid={errors[nombre] ? true : undefined}
        aria-describedby={errors[nombre] ? `entidad-${nombre}-error` : undefined}
        {...register(nombre)}
      />
      {errors[nombre]?.message && <p id={`entidad-${nombre}-error`} className="text-sm text-destructive">{tKnown(errors[nombre].message)}</p>}
    </div>
  )

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardar.isPending && onCerrar()}>
      <DialogContent showCloseButton={!guardar.isPending} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {entidad ? t('Editar entidad {id}', { id: entidad.idEntidad }) : t('Nueva entidad')}
          </DialogTitle>
          <DialogDescription>
            {entidad ? t('Cambia solo lo que necesites.') : t('La entidad se crea inactiva y con su organización en WorkOS.')}
          </DialogDescription>
        </DialogHeader>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit((datos) => guardar.mutate(datos))(event)}>
          {campo('nombre', t('Nombre'))}
          {campo('ruc', 'RUC')}
          {entidad && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="entidad-estado">{t('Estado')}</Label>
              <select id="entidad-estado" aria-describedby="entidad-estado-ayuda" className="h-9 rounded-md border border-input bg-field px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring" {...register('estado')}>
                <option value="A">{t('Activa')}</option>
                <option value="I" disabled={principal}>{t('Inactiva')}</option>
              </select>
              <p id="entidad-estado-ayuda" className="text-xs text-muted-foreground">
                {principal ? t('La entidad principal no se puede desactivar.') : t('Todavía no se pueden activar entidades adicionales.')}
              </p>
            </div>
          )}
          {guardar.isError && <ErrorEntidad error={guardar.error} />}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={guardar.isPending} onClick={onCerrar}>{t('Cancelar')}</Button>
            <Button type="submit" disabled={guardar.isPending}>
              {guardar.isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
              {t('Guardar')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
