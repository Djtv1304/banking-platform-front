import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { useTranslate, useTranslateKnown, useLanguage } from '@/shared/i18n/use-translate'
import { usePuedeFuncion, usePermisos, hasPermission, PERMISOS } from '@/features/auth'
import { useState, type ReactNode } from 'react'
import { Ban, LockKeyhole, LockKeyholeOpen, Power, PowerOff } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Button } from '@/shared/ui'
import type { EstadoUsuario, UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { EstadoUsuarioBadge } from '@/features/usuarios/components/EstadoUsuarioBadge'
import { Dato } from '@/features/usuarios/components/detalle/Bloques'
import { CambiarEstadoDialog } from '@/features/usuarios/components/detalle/CambiarEstadoDialog'
import {
  etiquetaInvitacion,
  formatearFecha,
  formatearFechaHora,
  haceCuanto,
  invitacionCaducada,
  tonoEstado,
  type TonoEstado,
} from '@/features/usuarios/lib/formato'

const PUNTO: Record<TonoEstado, string> = {
  activo: 'bg-primary',
  inactivo: 'bg-muted-foreground/50',
  bloqueado: 'bg-destructive',
  otro: 'bg-muted-foreground/50',
}

function resumenEstado(tono: TonoEstado, vinculado: boolean) {
  if (tono === 'bloqueado') return 'No puede ingresar hasta que lo desbloquees.'
  if (tono === 'inactivo') return 'No puede ingresar hasta que lo actives.'
  if (tono === 'activo') return vinculado ? 'Cuenta activa. El ingreso depende de la vigencia y los bloqueos.' : 'Podrá ingresar en cuanto complete su primer ingreso.'
  return 'Revisa este estado con el equipo de backend.'
}

/** Cómo va el primer ingreso cuando el usuario aún no está vinculado */
function notaPrimerIngreso(estadoInvitacion: string | null | undefined) {
  if (invitacionCaducada(estadoInvitacion)) return 'La invitación ya no es válida: hay que enviarle una nueva.'
  if (estadoInvitacion?.toLowerCase() === 'accepted') return 'Ya aceptó la invitación; falta que ingrese por primera vez.'
  return 'Aún no acepta la invitación que enviamos a su correo.'
}

interface AccesoUsuarioProps {
  children?: ReactNode
  usuario: UsuarioDetalle
  sinBaja: boolean
  onBaja: (error: unknown) => void
  esPropio: boolean
  onGuardado: (mensaje: AvisoUsuario) => void
}

/** Estado, primer ingreso, último acceso y los cambios de estado de AUT-08 */
export function AccesoUsuario({ usuario, esPropio, sinBaja, onBaja, onGuardado, children }: AccesoUsuarioProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const language = useLanguage()
  const puedeEditar = usePuedeFuncion('usuarios.administrar', hasPermission(usePermisos(), PERMISOS.usuariosEditar))
  const [destino, setDestino] = useState<EstadoUsuario | null>(null)
  const tono = tonoEstado(usuario.estado)
  const invitado = usuario.estado === 'Invitado'
  const bloqueo = tono === 'bloqueado' ? usuario.bloqueo : null
  const ultimo = usuario.ultimoAcceso ? haceCuanto(usuario.ultimoAcceso, new Date(), language) : null

  // Activo → desactivar o bloquear · Inactivo → activar o bloquear · Bloqueado → desbloquear o desactivar
  const acciones: { destino: EstadoUsuario; label: string; Icon: typeof Power; peligro: boolean }[] = [
    ...(tono !== 'activo' && !invitado
      ? [{ destino: 'Activo' as const, label: tono === 'bloqueado' ? 'Desbloquear' : 'Activar', Icon: tono === 'bloqueado' ? LockKeyholeOpen : Power, peligro: false }]
      : []),
    ...(tono !== 'inactivo' ? [{ destino: 'Inactivo' as const, label: 'Desactivar', Icon: PowerOff, peligro: true }] : []),
    ...(tono !== 'bloqueado' ? [{ destino: 'Bloqueado' as const, label: 'Bloquear', Icon: LockKeyhole, peligro: true }] : []),
  ]

  return (
    <section aria-labelledby="acceso-usuario" className="relative flex flex-col overflow-hidden rounded-3xl border border-border bg-card">
      <div className="flex flex-col gap-3 p-5">
        <h2 id="acceso-usuario" className="min-h-8 pr-28 text-lg font-semibold text-heading">
          {t("Acceso")}
        </h2>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-muted-foreground">{t("Estado administrativo")}</p>
          <p className="flex items-center gap-2.5 text-xl font-semibold text-heading">
            <span aria-hidden className={cn('size-2.5 rounded-full', PUNTO[tono])} />
            <EstadoUsuarioBadge estado={usuario.estado} />
          </p>
          <p className="text-sm text-muted-foreground">
            {invitado ? localize('La cuenta se activará con el primer ingreso válido.') : localize(resumenEstado(tono, usuario.vinculado))}
          </p>
        </div>

        {bloqueo && (
          <div className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
              <Ban aria-hidden className="size-4" />
              {bloqueo.fechaBloqueo ? t('Bloqueado el {fecha}', { fecha: formatearFechaHora(bloqueo.fechaBloqueo, language) }) : t('Bloqueado')}
            </p>
            <dl className="flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">{t("Motivo")}</dt>
                <dd className="font-medium break-words text-heading">{bloqueo.motivo || t('Sin motivo registrado')}</dd>
              </div>
              {bloqueo.observaciones && (
                <div>
                  <dt className="text-muted-foreground">{t("Observaciones")}</dt>
                  <dd className="break-words whitespace-pre-line text-heading">{bloqueo.observaciones}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </div>

      {puedeEditar && <footer className="flex flex-col gap-2 px-5 pb-4">
        <div className="flex flex-wrap gap-2">
          {acciones.map(({ destino: valor, label, Icon, peligro }) => {
            const bloqueadaPorSerPropio = esPropio && valor !== 'Activo'
            return (
              <Button
                key={valor}
                variant={peligro ? 'outline' : 'default'}
                size="lg"
                disabled={bloqueadaPorSerPropio || (valor === 'Activo' && !sinBaja)}
                onClick={() => setDestino(valor)}
                className={cn('flex-1 rounded-lg px-3', valor === 'Bloqueado' && 'border-amber-500/50 text-amber-800 hover:bg-amber-500/10 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-200', valor === 'Inactivo' && 'text-destructive hover:bg-destructive/10 hover:text-destructive')}
              >
                <Icon />
                {localize(label)}
              </Button>
            )
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {esPropio
            ? t('Es tu propio usuario: no puedes desactivarlo ni bloquearlo desde tu sesión.')
            : t('Desactivar o bloquear cierra de inmediato sus sesiones abiertas.')}
        </p>
      </footer>}

      <div className="px-5 pb-5">
        <dl className="grid gap-3 border-t border-border pt-4 grid-cols-2 text-sm">
          <Dato label={t("Primer ingreso")} nota={usuario.vinculado ? undefined : localize(notaPrimerIngreso(usuario.estadoInvitacion))}>
            {usuario.vinculado ? t('Completado') : t('Pendiente')}
          </Dato>
          {!usuario.vinculado && usuario.estadoInvitacion && (
            <Dato label={t("Invitación")}>{etiquetaInvitacion(usuario.estadoInvitacion) === usuario.estadoInvitacion ? usuario.estadoInvitacion : localize(etiquetaInvitacion(usuario.estadoInvitacion))}</Dato>
          )}
          <Dato label={t("Último ingreso")} nota={ultimo ?? undefined}>
            {usuario.ultimoAcceso ? formatearFechaHora(usuario.ultimoAcceso, language) : t('Todavía no ha ingresado')}
          </Dato>
          <Dato label={t("Usuario creado")}>{formatearFecha(usuario.fechaCreacion, language)}</Dato>
        </dl>
      </div>

      {children}
      <CambiarEstadoDialog
        usuario={usuario}
        destino={puedeEditar && (destino !== 'Activo' || sinBaja) ? destino : null}
        onBaja={error => { setDestino(null); onBaja(error) }}
        onCerrar={() => setDestino(null)}
        onGuardado={(mensaje) => {
          setDestino(null)
          onGuardado(mensaje)
        }}
      />
    </section>
  )
}
