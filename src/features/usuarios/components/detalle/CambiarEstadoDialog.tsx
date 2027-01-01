import { useMensajeValidacion } from '@/features/usuarios/lib/useMensajeValidacion'
import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { useTranslate } from '@/shared/i18n/use-translate'
import { RecuperacionUsuario } from '@/features/usuarios/components/detalle/RecuperacionUsuario'
import type { FormEvent } from 'react'
import type { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input } from '@/shared/ui'
import { useMensajeErrorCambio } from '@/features/usuarios/lib/useMensajeErrorCambio'
import {
  BLOQUEO_LIMITES,
  cambioEstadoSchema,
  type CambioEstado,
  type EstadoUsuario,
  type UsuarioDetalle,
} from '@/features/usuarios/api/usuarios.contract'
import { Campo } from '@/features/usuarios/components/Campo'
import { dialogoClassName, ErrorAccion } from '@/features/usuarios/components/detalle/Bloques'
import { useEditarUsuario } from '@/features/usuarios/hooks/useUsuarios'
import { ariaCampo, campoClassName } from '@/features/usuarios/lib/campos'
import { nombreCampo, nombreCompleto, tonoEstado } from '@/features/usuarios/lib/formato'

/** Solo el cambio a «Bloqueado» lleva campos: motivo (obligatorio) y observaciones */
const bloqueoSchema = cambioEstadoSchema.options[2]

type Bloqueo = z.input<typeof bloqueoSchema>

const BLOQUEO_VACIO: Bloqueo = { estado: 'Bloqueado', motivo: '', observaciones: '' }

interface Texto {
  titulo: string
  descripcion: string
  boton: string
  enCurso: string
  peligro: boolean
}

function texto(destino: EstadoUsuario, desdeBloqueado: boolean, nombre: string, traducir: ReturnType<typeof useTranslate>): Texto {
  if (destino === 'Bloqueado') {
    return {
      titulo: traducir("Bloquear usuario"),
      descripcion: traducir("Se cerrarán de inmediato todas las sesiones de {nombre}. No podrá ingresar hasta que se retire el bloqueo de seguridad. El motivo quedará registrado en su ficha.", { nombre }),
      boton: traducir("Bloquear usuario"),
      enCurso: traducir("Bloqueando…"),
      peligro: true,
    }
  }
  if (destino === 'Inactivo') {
    return {
      titulo: traducir("Desactivar usuario"),
      descripcion: traducir("Se cerrarán de inmediato todas las sesiones de {nombre}. La cuenta quedará inactiva hasta que la reactives. Esta acción no registra una baja laboral.", { nombre }),
      boton: traducir("Desactivar usuario"),
      enCurso: traducir("Desactivando…"),
      peligro: true,
    }
  }
  return desdeBloqueado
    ? {
        titulo: traducir("Desbloquear usuario"),
        descripcion: traducir("{nombre} podrá volver a ingresar al sistema con su usuario de siempre. Confirma que el motivo del bloqueo ya se resolvió.", { nombre }),
        boton: traducir("Desbloquear"),
        enCurso: traducir("Desbloqueando…"),
        peligro: false,
      }
    : {
        titulo: traducir("Activar usuario"),
        descripcion: traducir("{nombre} podrá volver a ingresar al sistema con su usuario de siempre.", { nombre }),
        boton: traducir("Activar usuario"),
        enCurso: traducir("Activando…"),
        peligro: false,
      }
}

interface CambiarEstadoDialogProps {
  usuario: UsuarioDetalle
  /** Estado al que se quiere llevar al usuario; null = cerrado */
  destino: EstadoUsuario | null
  onBaja: (error: unknown) => void
  onCerrar: () => void
  onGuardado: (mensaje: AvisoUsuario) => void
}

/** AUT-08 · `{ estado }` y, al bloquear, `motivo` y `observaciones`. Bloquear o desactivar corta sus sesiones */
export function CambiarEstadoDialog({ usuario, destino, onCerrar, onBaja, onGuardado }: CambiarEstadoDialogProps) {
  const traducir = useTranslate()
  const localize = useMensajeValidacion()
  const mensajeErrorCambio = useMensajeErrorCambio()
  const edicion = useEditarUsuario(usuario.idUsuario)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Bloqueo, unknown, z.output<typeof bloqueoSchema>>({
    resolver: zodResolver(bloqueoSchema),
    defaultValues: BLOQUEO_VACIO,
    shouldFocusError: true,
  })
  const pendiente = edicion.isPending
  const nombre = nombreCompleto(usuario)
  const t = destino ? texto(destino, tonoEstado(usuario.estado) === 'bloqueado', nombre, traducir) : null
  const errorCampo = (campo: 'motivo' | 'observaciones') => {
    const issue = errors[campo]
    return issue?.message && issue.type !== 'server' ? localize(issue.message) : issue?.message
  }
  const bloqueando = destino === 'Bloqueado'

  const cerrar = () => {
    if (pendiente) return
    reset(BLOQUEO_VACIO)
    edicion.reset()
    onCerrar()
  }

  const confirmar = async (cambio: CambioEstado) => {
    if (!t || edicion.bloqueado) return
    try {
      await edicion.mutateAsync(cambio)
      reset(BLOQUEO_VACIO)
      edicion.reset()
      const mensaje = destino === 'Bloqueado' ? 'Bloqueamos a {nombre} y cerramos sus sesiones abiertas.'
        : destino === 'Inactivo' ? 'Desactivamos a {nombre} y cerramos sus sesiones abiertas.'
        : tonoEstado(usuario.estado) === 'bloqueado' ? 'Desbloqueamos a {nombre}. Ya puede volver a ingresar.'
        : 'Activamos a {nombre}. Ya puede volver a ingresar.'
      onGuardado({ mensaje, valores: { nombre } })
    } catch (error) {
      if (toApiError(error).code === 'BAJA_PERSONAL_REGISTRADA') return onBaja(error)
      for (const { field, message } of toApiError(error).fields) {
        const campo = nombreCampo(field)
        if (campo === 'motivo' || campo === 'observaciones') setError(campo, { type: 'server', message }, { shouldFocus: true })
      }
    }
  }

  const enviar = (event: FormEvent) => {
    if (bloqueando) return void handleSubmit(confirmar)(event)
    event.preventDefault()
    if (destino) void confirmar({ estado: destino } as CambioEstado)
  }

  return (
    <Dialog open={destino !== null} onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent
        showCloseButton={!pendiente}
        onInteractOutside={(event) => {
          if (pendiente || bloqueando) event.preventDefault()
        }}
        className={dialogoClassName}
      >
        {t && (
          <form onSubmit={enviar} noValidate aria-busy={pendiente} className="flex flex-col gap-6">
            <DialogHeader className="gap-2">
              <DialogTitle className="text-2xl font-bold tracking-tight text-heading">{t.titulo}</DialogTitle>
              <DialogDescription className="text-base">{t.descripcion}</DialogDescription>
            </DialogHeader>

            {bloqueando && (
              <fieldset disabled={pendiente} className="flex min-w-0 flex-col gap-5">
                <Campo id="bloqueo-motivo" label={traducir('Motivo')} error={errorCampo('motivo')}>
                  <Input
                    id="bloqueo-motivo"
                    autoComplete="off"
                    aria-required
                    maxLength={BLOQUEO_LIMITES.motivo}
                    placeholder={traducir('Ej.: accesos fuera de horario')}
                    className={campoClassName}
                    {...ariaCampo('bloqueo-motivo', errorCampo('motivo'))}
                    {...register('motivo')}
                  />
                </Campo>
                <Campo
                  id="bloqueo-observaciones"
                  label={traducir('Observaciones (opcional)')}
                  error={errorCampo('observaciones')}
                  ayuda={traducir('Detalles que ayuden a quien revise el bloqueo después.')}
                >
                  <textarea
                    id="bloqueo-observaciones"
                    rows={3}
                    maxLength={BLOQUEO_LIMITES.observaciones}
                    className={cn(
                      campoClassName,
                      'h-auto min-h-24 w-full resize-y border py-3 text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive',
                    )}
                    {...ariaCampo(
                      'bloqueo-observaciones',
                      errorCampo('observaciones'),
                      traducir('Detalles que ayuden a quien revise el bloqueo después.'),
                    )}
                    {...register('observaciones')}
                  />
                </Campo>
              </fieldset>
            )}

            <RecuperacionUsuario idUsuario={usuario.idUsuario} onConfirmado={(mensaje) => {
              reset(BLOQUEO_VACIO)
              edicion.reset()
              onGuardado(mensaje)
            }} />
            {edicion.isError && !edicion.bloqueado && <ErrorAccion error={edicion.error}>{mensajeErrorCambio(edicion.error)}</ErrorAccion>}

            <DialogFooter className="-mx-6 -mb-6 rounded-b-3xl border-t border-border p-6 sm:-mx-8 sm:-mb-8 sm:px-8">
              <Button type="button" variant="outline" disabled={pendiente} onClick={cerrar} className="min-h-11 rounded-xl px-6">
                {traducir('Cancelar')}
              </Button>
              <Button
                type="submit"
                variant={t.peligro ? 'destructive' : 'default'}
                disabled={pendiente || edicion.bloqueado}
                className="min-h-11 rounded-xl px-6 font-semibold"
              >
                {pendiente && <LoaderCircle className="animate-spin" />}
                {pendiente ? t.enCurso : t.boton}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
