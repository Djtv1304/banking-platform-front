import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { RecuperacionUsuario } from '@/features/usuarios/components/detalle/RecuperacionUsuario'
import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui'
import { solicitudSinConfirmar } from '@/features/usuarios/api/usuarios.api'
import { useMensajeErrorCambio } from '@/features/usuarios/lib/useMensajeErrorCambio'
import type { RolUsuario, UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { dialogoClassName, ErrorAccion } from '@/features/usuarios/components/detalle/Bloques'
import { useCambiarRol } from '@/features/usuarios/hooks/useUsuarios'
import { nombreCompleto, OPCIONES_ROL } from '@/features/usuarios/lib/formato'

interface CambiarRolDialogProps {
  usuario: UsuarioDetalle
  open: boolean
  onOpenChange: (open: boolean) => void
  onGuardado: (mensaje: AvisoUsuario) => void
}

/** Todo cambio de roles es una solicitud: el servidor elige la aprobación que corresponde y conserva la vigencia */
export function CambiarRolDialog({ usuario, open, onOpenChange, onGuardado }: CambiarRolDialogProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const mensajeErrorCambio = useMensajeErrorCambio()
  const cambio = useCambiarRol(usuario.idUsuario)
  const pendiente = cambio.isPending
  // Hasta el primer ingreso la invitación lleva un solo rol, que no puede ser Administrador
  const invitado = !usuario.vinculado
  const actuales = usuario.roles ?? OPCIONES_ROL.filter(({ value }) => value === usuario.rol).map(({ value }) => value)
  const [elegidos, setElegidos] = useState<RolUsuario[] | null>(null)
  const seleccion = elegidos ?? (invitado && actuales.length > 1 ? [] : actuales)
  const sinCambio = seleccion.length === actuales.length && seleccion.every((rol) => actuales.includes(rol))

  const cerrar = () => {
    if (pendiente) return
    setElegidos(null)
    cambio.reset()
    onOpenChange(false)
  }

  const guardar = async () => {
    if (seleccion.length === 0 || sinCambio) return
    try {
      const resultado = await cambio.mutateAsync(seleccion)
      setElegidos(null)
      cambio.reset()
      if (resultado.tipo === 'solicitud') {
        onOpenChange(false)
        return
      }
      // 200: la ficha estaba desactualizada y el usuario ya tenía los roles pedidos
      const actualizado = resultado.usuario
      onGuardado({ mensaje: '{nombre} ya tiene estos roles: {roles}.', valores: { nombre: nombreCompleto(actualizado), roles: (actualizado.roles ?? seleccion).join(', ') } })
    } catch {
      /* El error se muestra en el diálogo */
    }
  }

  return (
    <Dialog open={open} onOpenChange={(abierto) => (abierto ? onOpenChange(true) : cerrar())}>
      <DialogContent showCloseButton={!pendiente} className={dialogoClassName}>
        <DialogHeader className="gap-2">
          <DialogTitle className="text-2xl font-bold tracking-tight text-heading">{t('Cambiar roles')}</DialogTitle>
          <DialogDescription className="text-base">
            {t('Elige los roles que corresponden a las funciones de {nombre}.', { nombre: nombreCompleto(usuario) })}
            {' '}{t('La vigencia actual se conserva. El cambio requiere la aprobación de otra persona y puede aplicarse en la siguiente sincronización del directorio.')}
          </DialogDescription>
        </DialogHeader>

        {invitado && <p className="rounded-xl bg-muted/50 p-4 text-sm">
          {t('Este usuario aún no inicia sesión por primera vez. Elige un solo rol; Administrador no está disponible hasta entonces. Si su invitación sigue pendiente, al aplicarse el cambio recibirá una nueva.')}
        </p>}

        <fieldset disabled={pendiente} className="min-w-0">
          <legend className="sr-only">{t('Roles del usuario')}</legend>
          <div className="divide-y divide-border rounded-2xl border border-border">
            {OPCIONES_ROL.map(({ value, label }) => {
              const marcado = seleccion.includes(value)
              const noDisponible = invitado && value === 'ADMIN' && !actuales.includes('ADMIN')
              return (
                <label
                  key={value}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 px-4 py-3.5 transition-colors first:rounded-t-2xl last:rounded-b-2xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-inset',
                    marcado ? 'bg-primary/10' : 'hover:bg-muted/60',
                    noDisponible && 'pointer-events-none opacity-60',
                  )}
                >
                  <input
                    type={invitado ? 'radio' : 'checkbox'}
                    disabled={noDisponible}
                    name="rol"
                    value={value}
                    checked={marcado}
                    onChange={() => { cambio.reset(); setElegidos(invitado ? [value] : marcado ? seleccion.filter((rol) => rol !== value) : [...seleccion, value]) }}
                    className="size-4 accent-primary"
                  />
                  <span className={cn('flex-1 text-[15px] text-heading', marcado && 'font-semibold')}>{localize(label)}</span>
                  {actuales.includes(value) && <span className="text-sm text-muted-foreground">{t('Rol actual')}</span>}
                </label>
              )
            })}
          </div>
        </fieldset>

        <RecuperacionUsuario idUsuario={usuario.idUsuario} />
        {cambio.isError && !cambio.bloqueado && <ErrorAccion error={cambio.error}>
          {solicitudSinConfirmar(cambio.error) ? t('Consulta Aprobaciones antes de repetir la solicitud.') : mensajeErrorCambio(cambio.error)}
        </ErrorAccion>}

        <DialogFooter className="-mx-6 -mb-6 rounded-b-3xl border-t border-border p-6 sm:-mx-8 sm:-mb-8 sm:px-8">
          <Button type="button" variant="outline" disabled={pendiente} onClick={cerrar} className="min-h-11 rounded-xl px-6">
            {t('Cancelar')}
          </Button>
          <Button type="button" disabled={pendiente || cambio.bloqueado || sinCambio || seleccion.length === 0} onClick={() => void guardar()} className="min-h-11 rounded-xl px-6 font-semibold">
            {pendiente && <LoaderCircle className="animate-spin" />}
            {pendiente ? t('Enviando…') : t('Enviar a aprobación')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
