import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { ROLES_USUARIO } from "@/features/usuarios/api/usuarios.contract"
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { AgenciasUsuarioPanel } from '@/features/usuarios/components/detalle/AgenciasUsuarioPanel'
import { useState, type ReactNode } from 'react'
import { Building2, KeyRound } from 'lucide-react'

import { Button } from '@/shared/ui'
import { formatRol, usePuedeFuncion, usePermisos, hasPermission, PERMISOS } from '@/features/auth'
import { useAgencias } from '@/features/catalogos'
import type { UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { Bloque } from '@/features/usuarios/components/detalle/Bloques'
import { CambiarAgenciaDialog } from '@/features/usuarios/components/detalle/CambiarAgenciaDialog'
import { CambiarRolDialog } from '@/features/usuarios/components/detalle/CambiarRolDialog'

import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { admiteCambioDirectorio } from '@/features/usuarios/lib/vigenciaDirectorio'
import { useRecuperacionUsuario, useSolicitudRoles } from '@/features/usuarios/hooks/useUsuarios'

interface RolYAgenciaProps {
  usuario: UsuarioDetalle
  esPropio: boolean
  /** Presente cuando el cambio de roles se envía a aprobación por el directorio */
  directorio?: { seguimiento: SeguimientoDirectorio; bloqueado: boolean; enCurso: boolean }
  onGuardado: (mensaje: AvisoUsuario) => void
}

/** Qué opera (rol, AUT-09) y dónde (agencia, AUT-08): cada uno con su propio cambio */
export function RolYAgencia({ usuario, esPropio, directorio, onGuardado }: RolYAgenciaProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const puedeEditar = usePuedeFuncion('usuarios.administrar', hasPermission(usePermisos(), PERMISOS.usuariosEditar))
  const solicitud = useSolicitudRoles(usuario.idUsuario)
  const recuperacion = useRecuperacionUsuario(usuario.idUsuario)
  const [dialogo, setDialogo] = useState<'rol' | 'agencia' | null>(null)
  const { data: agencias } = useAgencias()
  const agencia = agencias.find((item) => item.idAgencia === usuario.idAgencia)
  const roles = usuario.roles ?? (usuario.rol ? [usuario.rol] : [])
  const sinCambioRoles = !!directorio && !admiteCambioDirectorio(usuario)
  const esCajero = roles.includes('CAJERO')

  const guardado = (mensaje: AvisoUsuario) => {
    setDialogo(null)
    onGuardado(mensaje)
  }

  return (
    <Bloque id="rol-agencia" titulo={t("Rol y agencia")}>
      <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
        <Fila
          Icon={KeyRound}
          titulo={t("Roles")}
          valor={roles.length ? roles.map(rol => ROLES_USUARIO.some(r => r === rol) ? localize(formatRol(rol)) : rol).join(', ') : t('Sin roles asignados')}
          sinValor={roles.length === 0}
          nota={solicitud || directorio?.enCurso ? t('Ya hay una solicitud en curso para este usuario. Consúltala en Aprobaciones.')
            : sinCambioRoles ? t('Solo se pueden cambiar los roles de un usuario activo que ya aceptó su invitación.') : t("Define los módulos que puede operar.")}
          accion={puedeEditar && !esPropio &&
            <Button variant="outline" size="lg" disabled={!!solicitud || !!recuperacion || sinCambioRoles || directorio?.bloqueado} onClick={() => setDialogo('rol')} className="rounded-lg px-3">
              {usuario.rol ? t('Cambiar') : t('Asignar')}
            </Button>
          }
        />
        <Fila
          Icon={Building2}
          titulo={t("Agencia principal")}
          valor={agencia ? agencia.nombre : usuario.idAgencia ? t('Agencia {id}', { id: usuario.idAgencia }) : t('Sin agencia asignada')}
          sinValor={!usuario.idAgencia}
          nota={agencia ? t('Código {codigo}{ciudad}{estado}', {
            codigo: agencia.idAgencia, ciudad: agencia.ciudad ? ', ' + agencia.ciudad : '',
            estado: agencia.estado !== 'A' ? t('. La agencia no está activa.') : '',
          }) : t('Donde registra sus operaciones.')}
          accion={puedeEditar && !esPropio &&
            <Button variant="outline" size="lg" disabled={!!recuperacion || !esCajero} onClick={() => setDialogo('agencia')} className="rounded-lg px-3">
              {usuario.idAgencia ? t('Cambiar') : t('Asignar')}
            </Button>
          }
        />
      </ul>

      <AgenciasUsuarioPanel idUsuario={usuario.idUsuario} roles={roles} esPropio={esPropio} onGuardado={onGuardado} />
      <CambiarRolDialog
        usuario={usuario}
        seguimiento={directorio?.seguimiento}
        open={puedeEditar && !esPropio && dialogo === 'rol'}
        onOpenChange={(abierto) => setDialogo(abierto ? 'rol' : null)}
        onGuardado={guardado}
      />
      <CambiarAgenciaDialog
        usuario={usuario}
        open={puedeEditar && !esPropio && dialogo === 'agencia'}
        onOpenChange={(abierto) => setDialogo(abierto ? 'agencia' : null)}
        onGuardado={guardado}
      />
    </Bloque>
  )
}

function Fila({
  Icon,
  titulo,
  valor,
  sinValor,
  nota,
  accion,
}: {
  Icon: typeof KeyRound
  titulo: string
  valor: string
  sinValor: boolean
  nota: string
  accion: ReactNode
}) {
  return (
    <li className="flex flex-wrap items-center gap-4 p-4 sm:px-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm text-muted-foreground">{titulo}</span>
        <span className={sinValor ? 'font-medium text-muted-foreground' : 'text-[17px] font-semibold text-heading'}>{valor}</span>
        <span className="text-sm text-muted-foreground">{nota}</span>
      </div>
      {accion}
    </li>
  )
}
