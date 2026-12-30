import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useBeforeUnload, useBlocker, useSearchParams } from 'react-router'
import { LoaderCircle, Save } from 'lucide-react'
import { z } from 'zod'

import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi, Input, InsigniaEstado, Label } from '@/shared/ui'
import {
  ID_ENTIDAD_PRINCIPAL,
  PLATAFORMA_ENTIDADES_KEY,
  entidadPlataformaFormSchema,
  listarEntidades,
  administradoresSchema,
  type EntidadPlataforma,
} from '@/features/organizacion/api/plataforma-entidades'
import { CamposAdministrador } from '@/features/organizacion/components/CamposAdministrador'
import { ejecutarAlta, pasosAlta, protegerBorrador, reintentarTalCual, type EstadoPaso } from '@/features/organizacion/lib/alta-cooperativa'

const ERRORES = {
  RUC_DUPLICADO: 'Ya existe una entidad con ese RUC.',
  ORGANIZACION_PENDIENTE: 'No se pudo crear la organización en WorkOS. Intente de nuevo.',
  SIEMBRA_NO_DISPONIBLE: 'No se pudieron sembrar los datos iniciales. Intente de nuevo.',
  PRIMER_ADMIN_NO_DISPONIBLE: 'No se pudo crear el administrador. Intente de nuevo.',
  PRIMER_ADMIN_YA_EXISTE: 'La entidad ya tiene un administrador registrado.',
  USUARIO_DUPLICADO: 'Ya existe un usuario con ese username, email o cédula.',
} as const satisfies Record<string, Message>

const PASOS = ['Entidad registrada', 'Organización en WorkOS', 'Catálogos iniciales', 'Administradores'] as const satisfies readonly Message[]

const ESTADOS = {
  pendiente: { texto: 'Pendiente', tono: 'neutro' },
  en_curso: { texto: 'En curso', tono: 'neutro' },
  completado: { texto: 'Completado', tono: 'exito' },
  error: { texto: 'Falló', tono: 'advertencia' },
  sin_confirmar: { texto: 'Sin confirmar', tono: 'advertencia' },
} as const satisfies Record<EstadoPaso, { texto: Message; tono: string }>

const CAMPOS_ENTIDAD = [['nombre', 'Nombre'], ['ruc', 'RUC']] as const
const TITULOS = ['Primer administrador', 'Segundo administrador'] as const satisfies readonly Message[]
const VACIO = { username: '', nombres: '', apellidos: '', email: '', cedula: '' }

/** Retomando una entidad ya registrada, sus datos no se vuelven a pedir ni a validar. */
function esquemaAlta(registrada: boolean) {
  const { nombre, ruc } = entidadPlataformaFormSchema().shape
  return z.object({ ...(registrada ? { nombre: z.string(), ruc: z.string() } : { nombre, ruc }), administradores: administradoresSchema })
}
type Formulario = z.infer<ReturnType<typeof esquemaAlta>>

export function AltaCooperativaPage() {
  const t = useTranslate()
  const [parametros] = useSearchParams()
  const pedida = Number(parametros.get('entidad')) || null
  // La entidad que se registre aquí se anota en la URL; el formulario no se vuelve a montar
  const [idInicial] = useState(pedida)
  const entidades = useQuery({
    queryKey: PLATAFORMA_ENTIDADES_KEY,
    queryFn: ({ signal }) => listarEntidades(signal),
    retry: false,
    enabled: idInicial !== null,
  })
  const retomada = entidades.data?.find((e) => e.idEntidad === idInicial) ?? null

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header>
        <Link to="/plataforma/entidades" className="text-sm text-link hover:underline">{t('Volver a entidades')}</Link>
        <h1 className="mt-2 text-[32px] leading-tight font-bold tracking-tight text-heading">{t('Alta de cooperativa')}</h1>
        <p className="mt-2 text-base text-muted-foreground">{t('Registra la cooperativa, sus catálogos iniciales y sus dos administradores.')}</p>
      </header>
      {idInicial === ID_ENTIDAD_PRINCIPAL ? (
        <Aviso>{t('La cooperativa principal ya opera y no necesita alta.')}</Aviso>
      ) : idInicial === null || retomada ? (
        <FormularioAlta inicial={retomada} />
      ) : entidades.isError ? (
        <ErrorApi error={entidades.error} />
      ) : entidades.isPending ? (
        <LoaderCircle aria-label={t('En curso')} className="animate-spin" />
      ) : (
        <Aviso tono="error">{t('No se encontró la entidad indicada.')}</Aviso>
      )}
    </div>
  )
}

function FormularioAlta({ inicial }: { inicial: EntidadPlataforma | null }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const cliente = useQueryClient()
  const [, setParametros] = useSearchParams()
  const [entidad, setEntidad] = useState(inicial)
  const incierto = useRef(false)
  const { register, handleSubmit, formState: { errors, isDirty } } = useForm<Formulario>({
    resolver: zodResolver(esquemaAlta(entidad !== null)),
    defaultValues: { nombre: inicial?.nombre ?? '', ruc: inicial?.ruc ?? '', administradores: [VACIO, VACIO] },
  })
  const alta = useMutation({
    mutationFn: ({ nombre, ruc, administradores }: Formulario) => ejecutarAlta({
      entidad,
      datosEntidad: { nombre, ruc },
      administradores,
      incierto,
      onEntidad: (guardada) => {
        setEntidad(guardada)
        setParametros({ entidad: String(guardada.idEntidad) }, { replace: true })
      },
    }),
    onSettled: () => cliente.invalidateQueries({ queryKey: PLATAFORMA_ENTIDADES_KEY }),
  })
  const pasos = pasosAlta({ entidad, completada: alta.isSuccess, enCurso: alta.isPending, error: alta.error })
  const codigo = alta.isError ? toApiError(alta.error).code : null
  const proteger = protegerBorrador({ isDirty, enCurso: alta.isPending, completada: alta.isSuccess })
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => proteger && currentLocation.pathname !== nextLocation.pathname)
  useBeforeUnload((event) => {
    if (proteger) {
      event.preventDefault()
      event.returnValue = ''
    }
  })

  const campo = (nombre: 'nombre' | 'ruc', etiqueta: string, fijo = false) => (
    <div key={nombre} className="flex flex-col gap-2">
      <Label htmlFor={`alta-${nombre}`}>{etiqueta}</Label>
      <Input
        id={`alta-${nombre}`}
        autoComplete="off"
        readOnly={fijo || alta.isPending}
        inputMode={nombre === 'ruc' ? 'numeric' : undefined}
        aria-invalid={errors[nombre] ? true : undefined}
        aria-describedby={errors[nombre] ? `alta-${nombre}-error` : undefined}
        {...register(nombre)}
      />
      {errors[nombre]?.message && <p id={`alta-${nombre}-error`} className="text-sm text-destructive">{tKnown(errors[nombre].message)}</p>}
    </div>
  )

  return (
    <>
      <section aria-label={t('Avance del alta')} aria-live="polite" className="rounded-2xl border border-border bg-card p-5">
        <ol className="flex flex-col gap-3">
          {PASOS.map((paso, indice) => (
            <li key={paso} className="flex items-center justify-between gap-3 text-sm">
              <span>{indice + 1}. {t(paso)}</span>
              <InsigniaEstado tono={ESTADOS[pasos[indice]].tono}>{t(ESTADOS[pasos[indice]].texto)}</InsigniaEstado>
            </li>
          ))}
        </ol>
      </section>
      {alta.isSuccess ? (
        <Aviso>
          {t('Cooperativa inicializada. Administradores: {usuarios}.', { usuarios: alta.data.administradores.map((persona) => persona.username).join(', ') })}{' '}
          {alta.data.administradores.filter((persona) => persona.estadoInvitacion === 'pending').map((persona) => <span key={persona.email}>{t('Se envió una invitación a {email}.', { email: persona.email })}{' '}</span>)}
          {alta.data.entidad.estado === 'I' && t('La entidad sigue inactiva hasta que se habilite su activación; hasta entonces sus administradores no pueden entrar.')}
        </Aviso>
      ) : (
        <form noValidate className="flex flex-col gap-6" onSubmit={(event) => void handleSubmit((datos) => alta.mutate(datos))(event)}>
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-3 font-semibold text-heading">{t('Datos de la entidad')}</legend>
            {CAMPOS_ENTIDAD.map(([nombre, etiqueta]) => campo(nombre, etiqueta === 'RUC' ? etiqueta : t(etiqueta), entidad !== null))}
          </fieldset>
          {TITULOS.map((titulo, indice) => (
            <CamposAdministrador
              key={titulo}
              titulo={t(titulo)}
              prefijo={`alta-${indice}`}
              registrar={(nombre) => register(`administradores.${indice}.${nombre}`)}
              errores={errors.administradores?.[indice]}
              soloLectura={alta.isPending}
            />
          ))}
          {alta.isError && (
            <>
              <ErrorApi error={alta.error} mensaje={codigo && codigo in ERRORES ? t(ERRORES[codigo as keyof typeof ERRORES]) : undefined} />
              {reintentarTalCual(alta.error) && (
                <p className="text-sm text-muted-foreground">{t('Reintenta con los mismos datos de los administradores: lo ya creado no se duplica.')}</p>
              )}
            </>
          )}
          <Button type="submit" disabled={alta.isPending} className="self-start">
            {alta.isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
            {alta.isError ? t('Reintentar alta') : t('Dar de alta')}
          </Button>
        </form>
      )}
      <Dialog open={bloqueo.state === 'blocked'} onOpenChange={(abierto) => !abierto && bloqueo.reset?.()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('¿Descartar los cambios?')}</DialogTitle>
            <DialogDescription>
              {alta.isPending
                ? t('El guardado está en curso. Espera a que termine antes de salir.')
                : t('Tienes cambios sin guardar. Si sales, perderás este borrador.')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => bloqueo.reset?.()}>{t('Seguir editando')}</Button>
            <Button disabled={alta.isPending} onClick={() => bloqueo.proceed?.()}>{t('Descartar cambios')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
