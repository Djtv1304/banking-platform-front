import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RUTA_ELEGIR_ESPACIO } from '@/app/router/espacios'
import { funcionesDeRuta } from '@/app/router/funciones-ruta'
import { actualizarAccesosPorActividad } from '@/features/auth/session'

import { ServidorSinRespuesta } from '@/app/router/pantallas'
import { Aviso, Cargando, ErrorApi } from '@/shared/ui'
import { canAccess, puedeDelegarse, rutaDelegada, useEncargosVigentes, hasAnyRole, hasPermission, obtenerContextoAgencias, permiteModulo, permiteSeccion, rutaLoginConRetorno, sanitizeReturnTo, useAccessProfile, useAuthStatus, useAuthStore, usePermisos, type AccessProfile, type Permiso } from '@/features/auth'
import { useTranslate } from '@/shared/i18n/use-translate'

/** Mientras responde GET /api/v1/auth/me o se baja la primera pantalla. El texto aparece sólo si tarda, para que no parpadee en cada carga. */
export function SessionRestoring() {
  const t = useTranslate()
  return (
    <div className="flex min-h-svh items-center justify-center bg-shell">
      <div className="animate-in rounded-2xl bg-card px-6 fade-in-0 fill-mode-backwards delay-700"><Cargando texto={t('Cargando información…')} /></div>
    </div>
  )
}

/**
 * Rutas privadas: sin sesión redirige a /login?return_to=<ruta>. Va en la URL (no en el state del
 * router) porque el login sale de la SPA hacia WorkOS y el backend debe devolver al usuario ahí.
 */
export function RequireAuth() {
  const t = useTranslate()
  const status = useAuthStatus()
  const accesos = useAuthStore((state) => state.user?.accesosSecciones)
  const { pathname, search } = useLocation()
  const autorizacion = useAuthStore((s) => s.user?.autorizacion)
  const modulos = useAuthStore((s) => s.user?.modulos)
  const idOrganizacion = useAuthStore((s) => s.user?.idOrganizacion)
  useEffect(() => { void actualizarAccesosPorActividad() }, [pathname])
  const encargos = useEncargosVigentes()
  const delegada = rutaDelegada(pathname, encargos.acciones)

  if (status === 'restoring') return <SessionRestoring />
  if (status === 'unavailable') return <ServidorSinRespuesta />
  if (status === 'anonymous') {
    return <Navigate to={rutaLoginConRetorno(pathname, search)} replace />
  }
  // Lo contratado por la entidad limita a cualquier rol
  if (!permiteModulo(pathname, modulos)) return <Navigate to="/" replace state={SIN_ACCESO} />
  if (!autorizacion && !delegada && !permiteSeccion(pathname, accesos)) {
    // Un encargo puede abrirla: no se redirige antes de saberlo
    if (encargos.cargando && puedeDelegarse(pathname)) return <SessionRestoring />
    return pathname.replace(/\/$/, '').toLowerCase() === '/organizacion/agencias'
      ? <div className="mx-auto max-w-6xl p-6"><Aviso tono="error">{t('No tienes permiso para administrar agencias.')}</Aviso></div>
      : <Navigate to="/" replace />
  }
  // Otra cooperativa sin recargar: las pantallas se montan de nuevo, sin nombre, título ni formularios de la anterior
  return <Outlet key={idOrganizacion} />
}

/** Rutas públicas (login): con sesión activa redirige al destino pendiente o al Home. */
export function GuestOnly() {
  const status = useAuthStatus()
  const [searchParams] = useSearchParams()

  if (status === 'restoring') return <SessionRestoring />
  if (status === 'authenticated') {
    return <Navigate to={sanitizeReturnTo(searchParams.get('return_to')) ?? RUTA_ELEGIR_ESPACIO} replace />
  }
  return <Outlet />
}

/** Rutas restringidas por perfil (va dentro de RequireAuth): sin acceso redirige al Home. */
export function RequireProfile({ allowed }: { allowed: readonly AccessProfile[] }) {
  const profile = useAccessProfile()
  const autorizacion = useAuthStore((s) => s.user?.autorizacion)
  const { pathname } = useLocation()
  const funciones = funcionesDeRuta(pathname)
  if (autorizacion?.activa && funciones) return funciones.some((f) => autorizacion.funciones.includes(f)) ? <Outlet /> : <Navigate to="/" replace />

  if (!profile || !canAccess(profile, allowed)) return <Navigate to="/" replace />
  return <Outlet />
}

/** Administrador de plataforma: no lo da ningún rol; la API valida la misma concesión. */
export function RequirePlataforma() {
  const concedido = useAuthStore((s) => s.user?.administradorPlataforma)
  return concedido ? <Outlet /> : <Navigate to="/" replace state={SIN_ACCESO} />
}

export function RequireMatriz() {
  const t = useTranslate()
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  if (contexto.isPending) return <div aria-busy="true" />
  // Sin respuesta no se sabe qué agencia es: pedir que elija la matriz sería falso. Si ya se sabía, un
  // fallo al actualizar no quita la pantalla.
  if (!contexto.data) return <ErrorApi error={contexto.error} reintentar={() => void contexto.refetch()} />
  return contexto.data.agenciaEsMatriz
    ? <Outlet />
    : <Aviso tono="error">{t('Selecciona la agencia matriz para acceder a esta sección.')}</Aviso>
}

/** Dentro de RequireAuth: la URL directa respeta los mismos roles que el menú. */
/** Estado de navegación que el layout lee para avisar «No tienes acceso a esta sección». */
const SIN_ACCESO = { sinAcceso: true } as const

export function RequireRoles({ allowed, sinAcceso, permisoAlternativo }: { allowed: readonly string[]; sinAcceso?: ReactNode; permisoAlternativo?: Permiso }) {
  const roles = useAuthStore((state) => state.user?.roles)
  const permisos = usePermisos()
  const autorizacion = useAuthStore((s) => s.user?.autorizacion)
  const { pathname } = useLocation()
  const funciones = funcionesDeRuta(pathname)
  const encargos = useEncargosVigentes()
  if (autorizacion?.activa && funciones) return funciones.some((f) => autorizacion.funciones.includes(f)) ? <Outlet /> : <Navigate to="/" replace state={SIN_ACCESO} />
  if (hasAnyRole(roles ?? [], allowed) || (permisoAlternativo && hasPermission(permisos, permisoAlternativo)) || rutaDelegada(pathname, encargos.acciones)) return <Outlet />
  if (encargos.cargando && puedeDelegarse(pathname)) return <SessionRestoring />
  return sinAcceso ?? <Navigate to="/" replace state={SIN_ACCESO} />
}

/** Pantallas que solo sirven para escribir (registrar, abrir, solicitar): exigen el permiso. */
export function RequirePermiso({ permiso }: { permiso: Permiso }) {
  const permisos = usePermisos()
  const autorizacion = useAuthStore((s) => s.user?.autorizacion)
  const { pathname } = useLocation()
  const funciones = funcionesDeRuta(pathname)
  if (autorizacion?.activa && funciones) return funciones.some((f) => autorizacion.funciones.includes(f)) ? <Outlet /> : <Navigate to="/" replace state={SIN_ACCESO} />
  if (!hasPermission(permisos, permiso)) return <Navigate to="/" replace state={SIN_ACCESO} />
  return <Outlet />
}
