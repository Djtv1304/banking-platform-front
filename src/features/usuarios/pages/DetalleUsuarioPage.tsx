import { SeguridadAcceso } from '@/features/usuarios/components/detalle/SeguridadAcceso'
import { ROLES_USUARIO } from '@/features/usuarios/api/usuarios.contract'
import { toApiError } from '@/shared/api'
import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, CircleCheck, RefreshCw, X } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, ErrorApi } from '@/shared/ui'
import { formatRol, useAuthStore, usePermisos, usePuedeFuncion } from '@/features/auth'
import { mensajeErrorDetalle } from '@/features/usuarios/api/usuarios.api'
import type { UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { AccesoUsuario } from '@/features/usuarios/components/detalle/AccesoUsuario'
import { DatosPersonales } from '@/features/usuarios/components/detalle/DatosPersonales'
import { RolYAgencia } from '@/features/usuarios/components/detalle/RolYAgencia'
import { SesionesUsuarioPanel } from '@/features/usuarios/components/detalle/SesionesUsuarioPanel'
import { EstadoUsuarioBadge } from '@/features/usuarios/components/EstadoUsuarioBadge'
import { RecuperacionUsuario } from '@/features/usuarios/components/detalle/RecuperacionUsuario'
import { SolicitudEnviada } from '@/features/usuarios/components/SolicitudEnviada'
import { enCurso } from '@/features/usuarios/api/seguimientoDirectorio'
import { useDirectorio } from '@/features/usuarios/hooks/useDirectorio'
import { useSeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { useAccesoPersonal, useCuentaPropia, useLiberarSolicitudRoles, useUsuario } from '@/features/usuarios/hooks/useUsuarios'
import { accesoUsuarios } from '@/features/usuarios/lib/acceso'
import { leerIdUsuario } from '@/features/usuarios/lib/filtros'
import { iniciales, nombreCompleto, tonoEstado } from '@/features/usuarios/lib/formato'
import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { PestanaHistorial } from '@/features/auditoria'

/** AUT-07 (ficha), AUT-08 (datos, agencia y estado) y AUT-09 (rol) de un usuario interno */
export function DetalleUsuarioPage() {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const { idUsuario: param } = useParams()
  const idUsuario = leerIdUsuario(param)
  const roles = useAuthStore((state) => state.user?.roles)
  const sesion = useAuthStore((state) => state.user)
  const anterior = accesoUsuarios(roles ?? [], usePermisos())
  const acceso = { consulta: usePuedeFuncion('usuarios.consultar', anterior.consulta), creacion: usePuedeFuncion('usuarios.administrar', anterior.creacion) }
  const usuario = useUsuario(idUsuario, acceso.consulta)

  const esPropio = useCuentaPropia(usuario.data?.email)
  const contenido = (() => {
    if (!acceso.consulta) {
      return <Aviso tono="error">{t("No tienes permiso para gestionar usuarios. Se requiere el rol ADMIN.")}</Aviso>
    }
    if (idUsuario === null) return <Aviso>{t("No existe un usuario con ese ID. Puede que el enlace esté incompleto.")}</Aviso>
    if (usuario.isPending) return <Cargando texto={t('Cargando la ficha del usuario…')} />
    if (usuario.isError && !usuario.data) {
      return (
        <Aviso tono="error" error={usuario.error}>
          {[403, 404, 429, 503].includes(toApiError(usuario.error).status ?? 0) ? localize(mensajeErrorDetalle(usuario.error)) : toApiError(usuario.error).message}
          <Button variant="outline" size="sm" disabled={usuario.isFetching} onClick={() => void usuario.refetch()} className="w-fit">
            <RefreshCw className={cn(usuario.isFetching && 'animate-spin')} />
            {t('Reintentar')}
          </Button>
        </Aviso>
      )
    }
    if (!usuario.data) return null
    return <FichaUsuario key={JSON.stringify([sesion?.idOrganizacion, sesion?.idUsuario, sesion?.idAgencia, sesion?.autorizacion?.version, usuario.data.idUsuario])} usuario={usuario.data} esPropio={esPropio} verAcceso={anterior.consulta && acceso.creacion} actualizando={usuario.isFetching} />
  })()

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Button asChild variant="ghost" size="lg" className="-ml-2.5 w-fit rounded-lg text-muted-foreground">
        <Link to="/usuarios">
          <ArrowLeft />
          {t('Usuarios del sistema')}
        </Link>
      </Button>
      {contenido}
      {idUsuario != null && <PestanaHistorial tipo="Organizacion.Usuarios" id={idUsuario} />}
    </div>
  )
}

function FichaUsuario({ usuario, esPropio, actualizando, verAcceso }: { verAcceso: boolean; usuario: UsuarioDetalle; esPropio: boolean; actualizando: boolean }) {
  const [errorBaja, registrarBaja] = useState<unknown>()
  const accesoPersonal = useAccesoPersonal(usuario.idUsuario, verAcceso)
  const baja = !!errorBaja || !!accesoPersonal.data?.baja
  const notificarBaja = (error: unknown) => {
    registrarBaja(error)
    void accesoPersonal.refetch()
  }
  const puedeCerrarSesiones = useAuthStore((state) => state.user?.roles.includes('ADMIN')
    && state.user.permisos.includes('seg-sesion-cerrar'))
  const t = useTranslate()
  const localize = useTranslateKnown()
  const [aviso, setAviso] = useState<AvisoUsuario | null>(null)
  // Con permiso para solicitar al directorio, se comprueba si ya hay una solicitud propia en curso para esta persona
  const directorio = useDirectorio()
  const porDirectorio = !esPropio && !!directorio.solicitar
  const seguimiento = useSeguimientoDirectorio(porDirectorio)
  const movimiento = seguimiento.solicitudes.find(s => s.idObjetivo === String(usuario.idUsuario) && enCurso(s))
  const solicitudRoles = useLiberarSolicitudRoles(usuario.idUsuario)
  // Una misma solicitud puede llegar por el 202 y por la bandeja: se avisa una sola vez
  const enviadas = [...new Set([movimiento?.idSolicitud, solicitudRoles.id])].filter(id => id !== undefined)
  const tono = tonoEstado(usuario.estado)

  return (
    <>
      <header className="flex flex-wrap items-center gap-5">
        <span
          aria-hidden
          className={cn(
            'flex size-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold tracking-wide sm:size-[72px] sm:text-2xl',
            tono === 'activo' ? 'bg-brand-navy-deep text-white' : 'bg-muted text-muted-foreground',
          )}
        >
          {iniciales(usuario)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight break-words text-heading sm:text-[36px]">
            {nombreCompleto(usuario)}
          </h1>
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{usuario.username}</span>
            <EstadoUsuarioBadge estado={usuario.estado} />
            {esPropio && <Etiqueta>{t("Tu usuario")}</Etiqueta>}
            {actualizando && (
              <span className="flex items-center gap-1.5" role="status">
                <RefreshCw aria-hidden className="size-3.5 animate-spin" />
                {t('Actualizando')}
              </span>
            )}
          </div>
        </div>
      </header>

      <RecuperacionUsuario idUsuario={usuario.idUsuario} onConfirmado={setAviso} />
      {enviadas.map(id => <SolicitudEnviada key={id} id={id} />)}
      {seguimiento.error && <ErrorApi error={seguimiento.error} mensaje={t('No se pudo comprobar si hay solicitudes en curso.')} reintentar={seguimiento.actualizar} />}
      {solicitudRoles.error && <ErrorApi error={solicitudRoles.error} mensaje={t('No se pudo comprobar si hay solicitudes en curso.')} reintentar={solicitudRoles.reintentar} />}

      {aviso && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary/10 px-5 py-4 text-sm text-foreground">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-link" />
          <p className="flex-1">{t(aviso.mensaje, aviso.mensaje === '{nombre} ya tiene estos roles: {roles}.' && typeof aviso.valores?.roles === 'string' ? { ...aviso.valores, roles: aviso.valores.roles.split(', ').map(rol => ROLES_USUARIO.some(r => r === rol) ? localize(formatRol(rol)) : rol).join(', ') } : aviso.valores)}</p>
          <button
            type="button"
            onClick={() => setAviso(null)}
            aria-label={t('Cerrar aviso')}
            className="rounded-md p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {baja && <Aviso tono="error" error={errorBaja}>{t('La baja laboral está registrada. No se puede reactivar ni desbloquear a este usuario.')}</Aviso>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <DatosPersonales usuario={usuario} onGuardado={setAviso} />
          <RolYAgencia usuario={usuario} esPropio={esPropio} enCurso={!!movimiento} bloqueado={baja || (porDirectorio && seguimiento.bloqueado)} onGuardado={setAviso} />
          {puedeCerrarSesiones && <SesionesUsuarioPanel idUsuario={usuario.idUsuario} onCerrada={() => setAviso({ mensaje: 'Cerramos la sesión seleccionada.' })} />}
        </div>
        <div className="min-w-0">
          <AccesoUsuario usuario={usuario} esPropio={esPropio} sinBaja={verAcceso && accesoPersonal.isSuccess && !baja} onBaja={notificarBaja} onGuardado={setAviso}>
            {verAcceso && <SeguridadAcceso usuario={usuario} propio={esPropio} seguimiento={seguimiento} enCurso={!!movimiento} rolesEnCurso={!!solicitudRoles.id} acceso={accesoPersonal} baja={baja} onBaja={notificarBaja} />}
          </AccesoUsuario>
        </div>
      </div>
    </>
  )
}

function Etiqueta({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">{children}</span>
}
