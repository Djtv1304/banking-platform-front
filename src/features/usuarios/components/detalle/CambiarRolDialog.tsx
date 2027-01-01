import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { RecuperacionUsuario } from '@/features/usuarios/components/detalle/RecuperacionUsuario'
import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui'
import { useMensajeErrorCambio } from '@/features/usuarios/lib/useMensajeErrorCambio'
import type { RolUsuario, UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { dialogoClassName, ErrorAccion } from '@/features/usuarios/components/detalle/Bloques'
import { ErrorDirectorio } from '@/features/usuarios/components/Directorio'
import { solicitarCambio } from '@/features/usuarios/api/directorio'
import { useMovimientoDirectorio } from '@/features/usuarios/hooks/useMovimientoDirectorio'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { useCambiarRol } from '@/features/usuarios/hooks/useUsuarios'
import { nombreCompleto, OPCIONES_ROL } from '@/features/usuarios/lib/formato'

interface CambiarRolDialogProps {
  usuario: UsuarioDetalle
  /** Con permiso de directorio el cambio siempre se envía a aprobación */
  seguimiento?: SeguimientoDirectorio
  open: boolean
  onOpenChange: (open: boolean) => void
  onGuardado: (mensaje: AvisoUsuario) => void
}

export function CambiarRolDialog({ usuario, seguimiento, open, onOpenChange, onGuardado }: CambiarRolDialogProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const mensajeErrorCambio = useMensajeErrorCambio()
  const directo = useCambiarRol(usuario.idUsuario)
  const propuesta = useMovimientoDirectorio(usuario.idUsuario, seguimiento, (roles: RolUsuario[]) => solicitarCambio(usuario.idUsuario, { roles }))
  const actuales = usuario.roles ?? OPCIONES_ROL.filter(({ value }) => value === usuario.rol).map(({ value }) => value)
  const [elegidos, setElegidos] = useState<RolUsuario[] | null>(null)
  const seleccion = elegidos ?? actuales
  // Otorgar Administrador conserva su aprobación propia (SEG-ADMIN-ROL), que el servidor ya exige siempre
  const porDirectorio = !!seguimiento && !(seleccion.includes('ADMIN') && !actuales.includes('ADMIN'))
  const pendiente = directo.isPending || propuesta.isPending
  const sinCambio = seleccion.length === actuales.length && seleccion.every((rol) => actuales.includes(rol))

  const cerrar = () => {
    if (pendiente) return
    setElegidos(null)
    directo.reset()
    propuesta.reset()
    onOpenChange(false)
  }

  const guardar = async () => {
    if (seleccion.length === 0 || sinCambio) return
    try {
      const resultado = await (porDirectorio ? propuesta : directo).mutateAsync(seleccion)
      setElegidos(null)
      directo.reset()
      propuesta.reset()
      if (resultado.tipo === 'solicitud') {
        onOpenChange(false)
        return
      }
      const actualizado = resultado.usuario
      onGuardado({ mensaje: '{nombre} ahora tiene estos roles: {roles}.', valores: { nombre: nombreCompleto(actualizado), roles: (actualizado.roles ?? seleccion).join(', ') } })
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
            {seguimiento && <> {t('La vigencia actual se conserva. El cambio requiere aprobación independiente.')}</>}
          </DialogDescription>
        </DialogHeader>

        <fieldset disabled={pendiente} className="min-w-0">
          <legend className="sr-only">{t('Roles del usuario')}</legend>
          <div className="divide-y divide-border rounded-2xl border border-border">
            {OPCIONES_ROL.map(({ value, label }) => {
              const marcado = seleccion.includes(value)
              return (
                <label
                  key={value}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 px-4 py-3.5 transition-colors first:rounded-t-2xl last:rounded-b-2xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-inset',
                    marcado ? 'bg-primary/10' : 'hover:bg-muted/60',
                  )}
                >
                  <input
                    type="checkbox"
                    name="rol"
                    value={value}
                    checked={marcado}
                    onChange={() => { directo.reset(); propuesta.reset(); setElegidos(marcado ? seleccion.filter((rol) => rol !== value) : [...seleccion, value]) }}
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
        {directo.isError && !directo.bloqueado && <ErrorAccion error={directo.error}>{mensajeErrorCambio(directo.error)}</ErrorAccion>}
        {propuesta.isError && <ErrorDirectorio error={propuesta.error} />}

        <DialogFooter className="-mx-6 -mb-6 rounded-b-3xl border-t border-border p-6 sm:-mx-8 sm:-mb-8 sm:px-8">
          <Button type="button" variant="outline" disabled={pendiente} onClick={cerrar} className="min-h-11 rounded-xl px-6">
            {t('Cancelar')}
          </Button>
          <Button type="button" disabled={pendiente || directo.bloqueado || sinCambio || seleccion.length === 0} onClick={() => void guardar()} className="min-h-11 rounded-xl px-6 font-semibold">
            {pendiente && <LoaderCircle className="animate-spin" />}
            {pendiente ? t('Guardando…') : seguimiento ? t('Enviar a aprobación') : t('Guardar roles')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
