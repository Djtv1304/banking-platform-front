import { useMensajeValidacion } from '@/features/usuarios/lib/useMensajeValidacion'
import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { useTranslate } from '@/shared/i18n/use-translate'
import { usePuedeFuncion, usePermisos, hasPermission, PERMISOS } from '@/features/auth'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Lock, Pencil } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Button, Input } from '@/shared/ui'
import { useMensajeErrorCambio } from '@/features/usuarios/lib/useMensajeErrorCambio'
import {
  editarDatosSchema,
  USUARIO_LIMITES,
  type EditarDatos,
  type EditarDatosInput,
  type UsuarioDetalle,
} from '@/features/usuarios/api/usuarios.contract'
import { Campo } from '@/features/usuarios/components/Campo'
import { Bloque, Dato, ErrorAccion } from '@/features/usuarios/components/detalle/Bloques'
import { useEditarUsuario } from '@/features/usuarios/hooks/useUsuarios'
import { ariaCampo, campoClassName } from '@/features/usuarios/lib/campos'
import { nombreCampo } from '@/features/usuarios/lib/formato'
import { MENSAJE_CORREO, MENSAJE_NOMBRE, esCorreo, esNombre } from '@/shared/lib/validaciones'

const valores = (usuario: UsuarioDetalle): EditarDatosInput => ({
  nombres: usuario.nombres,
  apellidos: usuario.apellidos,
  email: usuario.email,
})

const REGLAS = {
  nombres: { cumple: esNombre, mensaje: MENSAJE_NOMBRE },
  apellidos: { cumple: esNombre, mensaje: MENSAJE_NOMBRE },
  email: { cumple: esCorreo, mensaje: MENSAJE_CORREO },
}

/** Solo los campos que cambiaron (AUT-08 es un PATCH parcial) */
function cambios(usuario: UsuarioDetalle, datos: EditarDatos) {
  const anteriores = valores(usuario)
  return Object.fromEntries(
    (Object.keys(datos) as (keyof EditarDatos)[])
      // El esquema pasa el correo a minúsculas: uno guardado con mayúsculas no es un cambio
      .filter((campo) => datos[campo] !== (campo === 'email' ? anteriores.email.trim().toLowerCase() : anteriores[campo].trim()))
      .map((campo) => [campo, datos[campo]]),
  ) as Partial<EditarDatos>
}

interface DatosPersonalesProps {
  usuario: UsuarioDetalle
  onGuardado: (mensaje: AvisoUsuario) => void
}

/** Nombres, apellidos y correo se editan aquí; usuario y cédula identifican a la persona y no cambian */
export function DatosPersonales({ usuario, onGuardado }: DatosPersonalesProps) {
  const t = useTranslate()
  const puedeEditar = usePuedeFuncion('usuarios.administrar', hasPermission(usePermisos(), PERMISOS.usuariosEditar))
  const [editando, setEditando] = useState(false)

  return (
    <Bloque
      id="datos-personales"
      titulo={t('Datos personales')}
      accion={
        puedeEditar && !editando && (
          <Button variant="outline" size="lg" onClick={() => setEditando(true)} className="rounded-lg px-3">
            <Pencil />
            {t('Editar')}
          </Button>
        )
      }
    >
      {editando && puedeEditar ? (
        <FormularioDatos
          usuario={usuario}
          onCancelar={() => setEditando(false)}
          onGuardado={(mensaje) => {
            setEditando(false)
            onGuardado(mensaje)
          }}
        />
      ) : (
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <Dato label={t('Nombres')}>{usuario.nombres}</Dato>
          <Dato label={t('Apellidos')}>{usuario.apellidos}</Dato>
          <Dato label={t('Correo electrónico')} nota={t('Correo de su cuenta de acceso.')}>
            {usuario.email}
          </Dato>
          <Dato label={t('Cédula')}>{usuario.cedula || t('Sin registrar')}</Dato>
          <Dato label={t('Usuario')}>{usuario.username}</Dato>
        </dl>
      )}
    </Bloque>
  )
}

function FormularioDatos({
  usuario,
  onCancelar,
  onGuardado,
}: {
  usuario: UsuarioDetalle
  onCancelar: () => void
  onGuardado: (mensaje: AvisoUsuario) => void
}) {
  const t = useTranslate()
  const localize = useMensajeValidacion()
  const mensajeErrorCambio = useMensajeErrorCambio()
  const edicion = useEditarUsuario(usuario.idUsuario)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<EditarDatosInput, unknown, EditarDatos>({
    resolver: zodResolver(editarDatosSchema),
    defaultValues: valores(usuario),
    shouldFocusError: true,
  })
  const pendiente = edicion.isPending
  const error = (campo: keyof EditarDatosInput) => {
    const issue = errors[campo]
    return issue?.message && issue.type !== 'server' ? localize(issue.message) : issue?.message
  }

  const enviar = handleSubmit(async (datos) => {
    if (edicion.bloqueado) return
    const patch = cambios(usuario, datos)
    if (Object.keys(patch).length === 0) {
      onCancelar()
      return
    }
    const invalidos = (Object.keys(patch) as (keyof typeof REGLAS)[]).filter((campo) => !REGLAS[campo].cumple(patch[campo] ?? ''))
    if (invalidos.length) {
      for (const campo of invalidos) setError(campo, { message: REGLAS[campo].mensaje }, { shouldFocus: campo === invalidos[0] })
      return
    }
    try {
      const { email, ...perfil } = patch
      if (!usuario.vinculado || email === undefined) {
        await edicion.mutateAsync(patch)
      } else {
        if (Object.keys(perfil).length) await edicion.mutateAsync(perfil)
        await edicion.mutateAsync({ email })
      }
      onGuardado({ mensaje: 'Guardamos los datos personales.' })
    } catch (e) {
      for (const { field, message } of toApiError(e).fields) {
        const campo = nombreCampo(field)
        if (campo in valores(usuario)) setError(campo as keyof EditarDatosInput, { type: 'server', message }, { shouldFocus: true })
      }
    }
  })

  return (
    <form onSubmit={enviar} noValidate aria-label={t('Editar datos personales')} aria-busy={pendiente} className="flex flex-col gap-6">
      <fieldset disabled={pendiente} className="grid min-w-0 gap-5 sm:grid-cols-2">
        <Campo id="editar-nombres" label={t('Nombres')} error={error('nombres')}>
          <Input
            id="editar-nombres"
            autoComplete="off"
            maxLength={USUARIO_LIMITES.nombres}
            className={campoClassName}
            {...ariaCampo('editar-nombres', error('nombres'))}
            {...register('nombres')}
          />
        </Campo>
        <Campo id="editar-apellidos" label={t('Apellidos')} error={error('apellidos')}>
          <Input
            id="editar-apellidos"
            autoComplete="off"
            maxLength={USUARIO_LIMITES.apellidos}
            className={campoClassName}
            {...ariaCampo('editar-apellidos', error('apellidos'))}
            {...register('apellidos')}
          />
        </Campo>
        <div className="sm:col-span-2">
          <Campo
            id="editar-email"
            label={t('Correo electrónico')}
            error={error('email')}
            ayuda={t('Revisa que sea correcto: es el correo de su cuenta de acceso.')}
          >
            <Input
              id="editar-email"
              type="email"
              autoComplete="off"
              maxLength={USUARIO_LIMITES.email}
              className={campoClassName}
              {...ariaCampo('editar-email', error('email'), t('Revisa que sea correcto: es el correo de su cuenta de acceso.'))}
              {...register('email')}
            />
          </Campo>
        </div>
      </fieldset>

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Lock aria-hidden className="size-4 shrink-0" />
        {t('El usuario ({usuario}) y la cédula identifican a la persona y no se pueden cambiar.', { usuario: usuario.username })}
      </p>

        {edicion.isError && !edicion.bloqueado && <ErrorAccion error={edicion.error}>{mensajeErrorCambio(edicion.error)}</ErrorAccion>}

      <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" disabled={pendiente} onClick={onCancelar} className="min-h-11 rounded-xl px-6">
          {t('Cancelar')}
        </Button>
        <Button type="submit" disabled={pendiente || edicion.bloqueado || !isDirty} className="min-h-11 rounded-xl px-6 font-semibold">
          {pendiente && <LoaderCircle className="animate-spin" />}
          {pendiente ? t('Guardando…') : t('Guardar cambios')}
        </Button>
      </div>
    </form>
  )
}
