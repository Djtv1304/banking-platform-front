import { useQuery } from '@tanstack/react-query'
import { leerAcceso } from '@/features/usuarios/api/accesoPersonal'
import { SeguridadAcceso } from '@/features/usuarios/components/detalle/SeguridadAcceso'
import { ROLES_USUARIO } from '@/features/usuarios/api/usuarios.contract'
import { toApiError } from '@/shared/api'
import { useLanguage, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, CircleCheck, RefreshCw, X } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { formatRol, useAuthStore, usePermisos, usePuedeFuncion } from '@/features/auth'
import { mensajeErrorDetalle } from '@/features/usuarios/api/usuarios.api'
import type { UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { AccesoUsuario } from '@/features/usuarios/components/detalle/AccesoUsuario'
import { DatosPersonales } from '@/features/usuarios/components/detalle/DatosPersonales'
import { RolYAgencia } from '@/features/usuarios/components/detalle/RolYAgencia'
import { SesionesUsuarioPanel } from '@/features/usuarios/components/detalle/SesionesUsuarioPanel'
import { EstadoUsuarioBadge } from '@/features/usuarios/components/EstadoUsuarioBadge'
import { SeguimientoCambioUsuario } from '@/features/usuarios/components/detalle/SeguimientoCambioUsuario'
import { useUsuario } from '@/features/usuarios/hooks/useUsuarios'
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
  const emailSesion = sesion?.email?.trim().toLowerCase()
  const anterior = accesoUsuarios(roles ?? [], usePermisos())
  const acceso = { consulta: usePuedeFuncion('usuarios.consultar', anterior.consulta), creacion: usePuedeFuncion('usuarios.administrar', anterior.creacion) }
  const usuario = useUsuario(idUsuario, acceso.consulta)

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
    const esPropio = !emailSesion || emailSesion === usuario.data.email.trim().toLowerCase()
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
  const actor = useAuthStore(s => s.user)
  const [errorBaja, registrarBaja] = useState<unknown>()
  const accesoPersonal = useQuery({
    queryKey: ['usuarios', 'acceso', actor?.idOrganizacion, actor?.idUsuario, actor?.idAgencia, usuario.idUsuario],
    queryFn: ({ signal }) => leerAcceso(usuario.idUsuario, signal),
    enabled: verAcceso, retry: false, refetchInterval: 30000, gcTime: 0,
  })
  const baja = !!errorBaja || !!accesoPersonal.data?.baja
  const notificarBaja = (error: unknown) => {
    registrarBaja(error)
    void accesoPersonal.refetch()
  }
  const puedeCerrarSesiones = useAuthStore((state) => state.user?.roles.includes('ADMIN')
    && state.user.permisos.includes('seg-sesion-cerrar'))
  const t = useTranslate()
  const localize = useTranslateKnown()
  const language = useLanguage()
  const [aviso, setAviso] = useState<AvisoUsuario | null>(null)
  const estado = aviso?.estadoSolicitud
  const estadoVisible = estado && ['Pendiente', 'Aprobada', 'Ejecutada', 'Rechazada', 'Cancelada', 'Fallida'].includes(estado)
    ? localize(estado).toLocaleLowerCase(language) : estado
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

      <SeguimientoCambioUsuario idUsuario={usuario.idUsuario} onConfirmado={setAviso} />

      {aviso && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary/10 px-5 py-4 text-sm text-foreground">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-link" />
          <p className="flex-1">{t(aviso.mensaje, aviso.mensaje === '{nombre} ahora tiene estos roles: {roles}.' && typeof aviso.valores?.roles === 'string' ? { ...aviso.valores, roles: aviso.valores.roles.split(', ').map(rol => ROLES_USUARIO.some(r => r === rol) ? localize(formatRol(rol)) : rol).join(', ') } : { ...aviso.valores, ...(estadoVisible ? { estado: estadoVisible } : {}) })}</p>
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

      {verAcceso && <SeguridadAcceso usuario={usuario} propio={esPropio} acceso={accesoPersonal} baja={baja} onBaja={notificarBaja} />}
      {baja && <Aviso tono="error" error={errorBaja}>{t('La baja laboral está registrada. No se puede reactivar ni desbloquear a este usuario.')}</Aviso>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <DatosPersonales usuario={usuario} onGuardado={setAviso} />
          <RolYAgencia usuario={usuario} esPropio={esPropio} onGuardado={setAviso} />
          {puedeCerrarSesiones && <SesionesUsuarioPanel idUsuario={usuario.idUsuario} onCerrada={() => setAviso({ mensaje: 'Cerramos la sesión seleccionada.' })} />}
        </div>
        <div className="lg:sticky lg:top-0">
          <AccesoUsuario usuario={usuario} esPropio={esPropio} sinBaja={verAcceso && accesoPersonal.isSuccess && !baja} onBaja={notificarBaja} onGuardado={setAviso} />
        </div>
      </div>
    </>
  )
}

function Etiqueta({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">{children}</span>
}
