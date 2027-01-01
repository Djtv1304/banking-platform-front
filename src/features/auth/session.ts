import { ENCARGOS_KEY, ENCARGOS_URL } from '@/features/auth/lib/encargos'
import type { QueryClient } from '@tanstack/react-query'
import { setAgenciaCambiadaHandler, setUnauthorizedHandler, setForbiddenHandler, toApiError, fijarContextoAgencia, limpiarContextoAgencia } from '@/shared/api'
import { getMe, logout } from '@/features/auth/api/auth.api'
import { AUTH_ENDPOINTS, ORGANIZACION_NO_AUTORIZADA, esMotivoCierre, type MeResponse, type MotivoCierre } from '@/features/auth/api/auth.contract'
import { iniciarControlInactividad, permiteActualizarAccesos, useInactividad } from '@/features/auth/inactividad'
import { useEstadoAccesos } from '@/features/auth/store/estado-accesos.store'
import { escuchar, publicar } from '@/features/auth/lib/canal-sesion'
import { guardarCierrePendiente } from '@/features/auth/lib/cierre-pendiente'
import { sanitizeReturnTo } from '@/features/auth/lib/return-to'
import { useAuthStore } from '@/features/auth/store/auth.store'

let sessionCache: Pick<QueryClient, 'clear'> | null = null
let pending: { user: MeResponse; promise: Promise<boolean> } | null = null
let ultimaRevisionAccesos = 0
let ultimoIntentoAccesos = 0
const REVISAR_ACCESOS_TRAS_MS = 30_000
/** Solo mira el reloj; la petición sale como mucho cada REVISAR_ACCESOS_TRAS_MS */
const MIRAR_RELOJ_CADA_MS = 1_000
/** `focus` y `visibilitychange` llegan juntos al volver: cuentan como una sola revisión */
const MISMO_REGRESO_MS = 1_000

function compareAccessValues(a: string, b: string) {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function accessKey(user: MeResponse) {
  const roles = [...new Set(user.roles.map((role) => role.trim().toUpperCase()))].sort(compareAccessValues)
  const permissions = [...new Set(user.permisos)].sort(compareAccessValues)
  return JSON.stringify([
    user.idUsuario,
    user.idOrganizacion,
    user.idAgencia,
    roles,
    permissions,
    user.accesosSecciones?.version ?? null,
    user.autorizacion?.version ?? null,
    user.administradorPlataforma ?? false,
    user.modulos ? [...user.modulos].sort(compareAccessValues) : null,
  ])
}

/**
 * Olvida al usuario y vacía la caché de consultas (datos de clientes, cuentas o tarjetas no deben
 * seguir en memoria ni mostrarse a quien entre después). Avisa a las demás pestañas para que
 * todas vayan al login a la vez; RequireAuth guarda la ruta actual como `return_to`.
 */
function cerrarSesionLocal(motivo: MotivoCierre | null) {
  const teniaSesion = useAuthStore.getState().user !== null
  limpiarContextoAgencia()
  useAuthStore.getState().clearSession(motivo)
  sessionCache?.clear()
  if (teniaSesion) publicar({ tipo: 'cerrada', motivo })
}

/**
 * La página trabaja con una sola agencia desde que se abre. Si la sesión pasó a otra, se avisa y la
 * página sigue en la suya: aplicar la nueva aquí borraría lo que la persona estaba escribiendo.
 */
function conservarAgencia(previous: MeResponse, current: MeResponse): MeResponse {
  if (previous.idUsuario !== current.idUsuario || previous.idOrganizacion !== current.idOrganizacion) {
    // Otra persona u otra cooperativa: nada de la anterior (tampoco su agencia) sigue en la página
    // getMe no reemplaza el contexto ya fijado: se suelta y se vuelve a fijar la agencia vigente
    limpiarContextoAgencia()
    fijarContextoAgencia(current.idAgencia)
    useEstadoAccesos.setState({ agenciaCambiada: false })
    return current
  }
  const agenciaCambiada = previous.idAgencia !== current.idAgencia
  useEstadoAccesos.setState({ agenciaCambiada })
  if (!agenciaCambiada) return current
  return { ...current, idAgencia: previous.idAgencia, nombreAgencia: previous.nombreAgencia }
}

/** Relee /me: tras una acción del usuario (403, cambio de rol propio) o para detectar un bloqueo. */
export function refreshSession(): Promise<boolean> {
  const previous = useAuthStore.getState().user
  if (!previous) return Promise.resolve(false)
  if (pending?.user === previous) return pending.promise

  const promise = (async () => {
    try {
      const leida = await getMe()
      // Un logout o una sesión nueva prevalecen sobre una respuesta antigua.
      if (useAuthStore.getState().user !== previous) return false
      const current = conservarAgencia(previous, leida)
      if (accessKey(previous) !== accessKey(current)) sessionCache?.clear()
      // Sin cambios se conserva el mismo usuario: la revisión periódica no debe repintar la pantalla
      if (JSON.stringify(previous) !== JSON.stringify(current)) useAuthStore.getState().setSession(current)
      ultimaRevisionAccesos = Date.now()
      useEstadoAccesos.setState({ fallo: false })
      return true
    } catch (error) {
      // Un 401 ya lo atendió el interceptor (con su motivo)
      if (useAuthStore.getState().user !== previous) return false
      if (toApiError(error).code === ORGANIZACION_NO_AUTORIZADA) await salir(ORGANIZACION_NO_AUTORIZADA)
      else if (toApiError(error).status === 403) cerrarSesionLocal(null)
      if (useAuthStore.getState().status === 'authenticated') useEstadoAccesos.setState({ fallo: true })
      // Una caída temporal no significa que la sesión haya terminado.
      return false
    }
  })()
  pending = { user: previous, promise }
  void promise.finally(() => {
    if (pending?.promise === promise) pending = null
  })
  return promise
}

async function revisarAccesos(trasMs: number) {
  const ahora = Date.now()
  if (useAuthStore.getState().status !== 'authenticated' || document.visibilityState === 'hidden'
      || !permiteActualizarAccesos() || ahora - Math.max(ultimaRevisionAccesos, ultimoIntentoAccesos) < trasMs) return
  ultimoIntentoAccesos = ahora
  await refreshSession()
}

/** Al navegar y mientras hay actividad comparten el plazo: una lectura cada 30 s, sin repetirla */
export const actualizarAccesosPorActividad = () => revisarAccesos(REVISAR_ACCESOS_TRAS_MS)

/**
 * Cierre decidido en el navegador, por inactividad o porque la organización ya no tiene entidad activa.
 * La sesión sigue viva en WorkOS: hay que navegar a su logout URL (POST /logout solo borra la cookie) o el
 * siguiente "Iniciar sesión" entraría sin pedir credenciales. El aviso y la ruta actual se guardan
 * para mostrarlos al volver a /login.
 */
async function salir(motivo: MotivoCierre) {
  const cierre = { motivo, returnTo: sanitizeReturnTo(`${window.location.pathname}${window.location.search}`) }
  guardarCierrePendiente(cierre)
  // Deja de mostrar datos ya, sin esperar al backend
  cerrarSesionLocal(motivo)
  let logoutUrl: string | null = null
  try {
    ;({ logoutUrl } = await logout())
  } catch {
    // Sin respuesta: la cookie queda y WorkOS cierra la sesión por inactividad en minutos
  }
  // /login pudo mostrarse (y borrar el aviso) mientras respondía el backend: se guarda otra vez antes de salir
  guardarCierrePendiente(cierre)
  // Sin URL de salida y ya en /login, recargar repetiría el mismo cierre sin fin
  if (logoutUrl || window.location.pathname !== '/login') window.location.href = logoutUrl ?? '/login'
}

/**
 * Mantiene la sesión al día:
 * - con sesión, vigila la inactividad (aviso al minuto 14 y cierre al 15);
 * - detecta un bloqueo releyendo /me cada 30 s y al recuperar el foco. Solo con la pestaña visible y
 *   actividad reciente: cada petición cuenta como uso en el servidor y, sin eso, nunca caducaría;
 * - escucha a las demás pestañas: un cierre en una cierra todas, y un login en una hace entrar a
 *   las que estaban en /login (sin volver a WorkOS, que reemplazaría la sesión recién creada).
 */
export function startSessionSync() {
  let detenerInactividad: (() => void) | null = null
  const alCambiarEstado = (status: string) => {
    if (status === 'authenticated' && !detenerInactividad) {
      detenerInactividad = iniciarControlInactividad(() => void salir('SESION_INACTIVA'))
    } else if (status !== 'authenticated' && detenerInactividad) {
      detenerInactividad()
      detenerInactividad = null
    }
  }
  alCambiarEstado(useAuthStore.getState().status)
  const desuscribir = useAuthStore.subscribe((state) => alCambiarEstado(state.status))

  const dejarDeEscuchar = escuchar((mensaje) => {
    const { status } = useAuthStore.getState()
    if (mensaje.tipo === 'cerrada' && status === 'authenticated') {
      limpiarContextoAgencia()
      useAuthStore.getState().clearSession(mensaje.motivo)
      sessionCache?.clear()
    }
    if (mensaje.tipo === 'iniciada') {
      const actual = useAuthStore.getState().user
      if (status === 'anonymous' || status === 'unavailable') void restoreSession()
      // La cookie es una para todas las pestañas: no se sigue mostrando lo de la sesión anterior
      else if (actual && (actual.idUsuario !== mensaje.idUsuario || actual.idOrganizacion !== mensaje.idOrganizacion)) void refreshSession()
    }
    if (mensaje.tipo === 'agencia-cambiada' && status === 'authenticated') {
      // Si vuelve a la agencia de esta página, el aviso ya no hace falta
      useEstadoAccesos.setState({ agenciaCambiada: mensaje.idAgencia !== useAuthStore.getState().user?.idAgencia })
    }
    if (mensaje.tipo === 'accesos-cambiados' && status === 'authenticated' && permiteActualizarAccesos()) void refreshSession()
  })

  const alVolver = () => { void revisarAccesos(MISMO_REGRESO_MS) }
  const vigilarBloqueo = setInterval(() => {
    if (useInactividad.getState().activo) void actualizarAccesosPorActividad()
  }, MIRAR_RELOJ_CADA_MS)
  window.addEventListener('focus', alVolver)
  document.addEventListener('visibilitychange', alVolver)

  return () => {
    desuscribir()
    dejarDeEscuchar()
    detenerInactividad?.()
    detenerInactividad = null
    clearInterval(vigilarBloqueo)
    window.removeEventListener('focus', alVolver)
    document.removeEventListener('visibilitychange', alVolver)
  }
}

/** Red caída, tiempo agotado, 5xx, límite de peticiones o una respuesta que no es del backend */
function servidorSinRespuesta(error: unknown) {
  const { status, code } = toApiError(error)
  return status === null || status >= 500 || status === 429 || code === 'respuesta_invalida'
}

/**
 * Al cargar la app pregunta al backend quién es el usuario.
 *
 * Así es como la SPA "se entera" de que el login terminó: el callback de FastAPI acaba con un 302
 * hacia la SPA, lo que es una carga completa de la página, y esta función se ejecuta en cada carga.
 * Si la cookie es válida → 200 y queda autenticado; si no → 401 y queda anónimo (con el motivo
 * que puso el interceptor, p. ej. al recargar tras 15 min de inactividad).
 */
export async function restoreSession() {
  // Entrar sin recargar (desde /login o tras un corte): nada de una sesión anterior puede seguir en caché.
  // En la carga inicial no hay nada que vaciar y se cancelarían las consultas en curso.
  const sinRecarga = useAuthStore.getState().status !== 'restoring'
  // Antes de getMe, que es quien fija la agencia de la página
  if (sinRecarga) limpiarContextoAgencia()
  try {
    const usuario = await getMe()
    if (sinRecarga) sessionCache?.clear()
    useAuthStore.getState().setSession(usuario)
    ultimaRevisionAccesos = Date.now()
    useEstadoAccesos.setState({ fallo: false, agenciaCambiada: false })
    publicar({ tipo: 'iniciada', idUsuario: usuario.idUsuario, idOrganizacion: usuario.idOrganizacion })
  } catch (error) {
    const { status, clearSession, marcarSinRespuesta } = useAuthStore.getState()
    // Un 401 ya lo atendió el interceptor y no se pisa su motivo.
    if (status !== 'restoring' && status !== 'unavailable') return
    if (toApiError(error).code === ORGANIZACION_NO_AUTORIZADA) {
      await salir(ORGANIZACION_NO_AUTORIZADA)
      return
    }
    // Un corte no dice nada de la sesión: se avisa y se puede reintentar, sin mandar a /login.
    if (servidorSinRespuesta(error)) marcarSinRespuesta()
    else clearSession()
  }
}

/**
 * Cierra la sesión en el backend (borra la cookie) y en WorkOS (navegando a su logout URL,
 * que luego devuelve al usuario al "Sign-out URI" configurado). Es lo que libera la sesión para
 * entrar desde otro dispositivo.
 */
export async function signOut() {
  let logoutUrl: string | null = null
  try {
    ;({ logoutUrl } = await logout())
  } catch {
    // Aunque el backend falle, se limpia el estado local
  }
  cerrarSesionLocal(null)
  window.location.href = logoutUrl ?? '/login'
}

/**
 * Conecta el cliente HTTP de `shared/api` con esta feature: un 401 de cualquier endpoint significa
 * que la sesión terminó (la cookie ya viene borrada, no hace falta llamar a /logout). Su `code`
 * dice por qué, y /login lo explica.
 */
export function registerAuthHandlers(queryClient: Pick<QueryClient, 'clear'> & Partial<Pick<QueryClient, 'invalidateQueries'>>) {
  sessionCache = queryClient
  setUnauthorizedHandler((error) => {
    const motivo = esMotivoCierre(error.code) ? error.code : null
    const { status, motivoCierre } = useAuthStore.getState()
    if (status === 'anonymous') {
      // Peticiones que siguieron en vuelo: sin cookie responden NO_AUTENTICADO y no deben
      // borrar el motivo que trajo el primer 401.
      useAuthStore.getState().clearSession(motivoCierre ?? motivo)
      queryClient.clear()
      return
    }
    cerrarSesionLocal(motivo)
  })
  setForbiddenHandler(async (url) => {
    // El 403 puede ser un encargo revocado. La propia consulta se excluye para no repetirse sin fin.
    if (url !== ENCARGOS_URL) void queryClient.invalidateQueries?.({ queryKey: ENCARGOS_KEY })
    // /me también puede rechazar un usuario desactivado: no volver a llamarse a sí mismo.
    if (url !== AUTH_ENDPOINTS.me) await refreshSession()
  })
  setAgenciaCambiadaHandler(() => useEstadoAccesos.setState({ agenciaCambiada: true }))
}
