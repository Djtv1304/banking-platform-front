import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ getMe: vi.fn(), refresh: vi.fn() }))
vi.mock('@/features/auth/api/auth.api', () => ({ ...api, logout: vi.fn() }))

import { apiClient, ApiError } from '@/shared/api'
import { registerAuthHandlers, refreshSession, restoreSession, startSessionSync } from '@/features/auth/session'
import { leerCierrePendiente, borrarCierrePendiente } from '@/features/auth/lib/cierre-pendiente'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useEstadoAccesos } from '@/features/auth/store/estado-accesos.store'
import type { MeResponse } from '@/features/auth/api/auth.contract'

const perfil: MeResponse = {
  idUsuario: 'user_demo', nombre: 'Operador demo', email: 'operador@example.invalid',
  idOrganizacion: 'org_demo', roles: ['ADMIN'], permisos: [], idAgencia: '001',
}

describe('sincronización del acceso de la sesión', () => {
  const cache = { clear: vi.fn() }
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.getState().setSession(perfil)
    useEstadoAccesos.setState({ fallo: false, agenciaCambiada: false })
    registerAuthHandlers(cache)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('actualiza al volver con actividad, sin sondeos periódicos', async () => {
    vi.useFakeTimers()
    const ventana = new EventTarget()
    vi.stubGlobal('window', ventana)
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
    api.getMe.mockResolvedValue(perfil)
    const detener = startSessionSync()
    try {
      ventana.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(5 * 60_000)
      expect(api.getMe).toHaveBeenCalledOnce()
      expect(api.refresh).not.toHaveBeenCalled()
    } finally { detener() }
  })

  it('al cerrar por inactividad guarda la ruta actual (sin query) para volver tras el login', async () => {
    vi.useFakeTimers()
    const guardado = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
      removeItem: (k: string) => void guardado.delete(k),
    })
    vi.stubGlobal('window', Object.assign(new EventTarget(), {
      location: { pathname: '/clientes/42', search: '?cedula=1712345675', href: '' },
    }))
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
    const detener = startSessionSync()
    try {
      await vi.advanceTimersByTimeAsync(16 * 60_000)
      expect(useAuthStore.getState()).toMatchObject({ status: 'anonymous', motivoCierre: 'SESION_INACTIVA' })
      expect(leerCierrePendiente()).toEqual({ motivo: 'SESION_INACTIVA', returnTo: '/clientes/42' })
      expect([...guardado.values()].join()).not.toContain('1712345675')
    } finally {
      borrarCierrePendiente()
      detener()
    }
  })

  it('si otra pestaña entra con otra cooperativa, relee la sesión y vacía la caché; con la misma no pide nada', async () => {
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
    api.getMe.mockResolvedValue({ ...perfil, idOrganizacion: 'org_otra' })
    const detener = startSessionSync()
    const otraPestana = new BroadcastChannel('enquocoop-sesion')
    try {
      otraPestana.postMessage({ tipo: 'iniciada', idUsuario: 'user_demo', idOrganizacion: 'org_demo' })
      otraPestana.postMessage({ tipo: 'iniciada', idUsuario: 'user_demo', idOrganizacion: 'org_otra' })
      await vi.waitFor(() => expect(useAuthStore.getState().user?.idOrganizacion).toBe('org_otra'))
      expect(api.getMe).toHaveBeenCalledOnce()
      expect(cache.clear).toHaveBeenCalledOnce()
    } finally {
      otraPestana.close()
      detener()
    }
  })

  it('un cierre en otra pestaña cierra esta con el mismo motivo', async () => {
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
    const detener = startSessionSync()
    const otraPestana = new BroadcastChannel('enquocoop-sesion')
    try {
      otraPestana.postMessage({ tipo: 'cerrada', motivo: 'SESION_REVOCADA' })
      await vi.waitFor(() => expect(useAuthStore.getState().status).toBe('anonymous'))
      expect(useAuthStore.getState().motivoCierre).toBe('SESION_REVOCADA')
      expect(cache.clear).toHaveBeenCalledOnce()
    } finally {
      otraPestana.close()
      detener()
    }
  })

  it('ante un 403 sincroniza el menú sin repetir la operación rechazada', async () => {
    api.getMe.mockResolvedValue({ ...perfil, roles: ['ASESOR'] })
    const adapter = vi.fn().mockRejectedValue({ isAxiosError: true, response: { status: 403, data: {} }, config: { url: '/api/v1/usuarios' } })
    await expect(apiClient.get('/api/v1/usuarios', { adapter })).rejects.toMatchObject({ status: 403 })
    expect(adapter).toHaveBeenCalledOnce()
    expect(api.getMe).toHaveBeenCalledOnce()
    expect(useAuthStore.getState().user?.roles).toEqual(['ASESOR'])
  })

  it('agrupa lecturas simultáneas y conserva la caché si el acceso no cambió', async () => {
    api.getMe.mockResolvedValue({ ...perfil, nombre: 'Nombre actualizado' })
    await Promise.all([refreshSession(), refreshSession()])
    expect(api.getMe).toHaveBeenCalledOnce()
    expect(cache.clear).not.toHaveBeenCalled()
    expect(useAuthStore.getState().user?.nombre).toBe('Nombre actualizado')
  })

  it('conserva la sesión ante un 503 y no confunde un fallo temporal con logout', async () => {
    api.getMe.mockRejectedValue(new ApiError('Temporal', 503, 'http_503'))
    await refreshSession()
    expect(useAuthStore.getState().user).toEqual(perfil)
    expect(cache.clear).not.toHaveBeenCalled()
  })

  it('limpia la caché al cambiar los permisos', async () => {
    api.getMe.mockResolvedValue({ ...perfil, permisos: ['clientes:consultar'] })
    await refreshSession()
    expect(cache.clear).toHaveBeenCalledOnce()
    expect(useEstadoAccesos.getState().agenciaCambiada).toBe(false)
  })

  it('si la sesión pasó a otra agencia avisa, y la página sigue en la suya sin perder lo escrito', async () => {
    api.getMe.mockResolvedValue({ ...perfil, idAgencia: '002', nombreAgencia: 'Norte' })
    await refreshSession()
    expect(useEstadoAccesos.getState().agenciaCambiada).toBe(true)
    expect(useAuthStore.getState().user?.idAgencia).toBe('001')
    expect(cache.clear).not.toHaveBeenCalled()
  })

  it('un cambio de permisos se aplica aunque la agencia también haya cambiado', async () => {
    api.getMe.mockResolvedValue({ ...perfil, idAgencia: '002', roles: ['ASESOR'] })
    await refreshSession()
    expect(useAuthStore.getState().user).toMatchObject({ idAgencia: '001', roles: ['ASESOR'] })
    expect(cache.clear).toHaveBeenCalledOnce()
  })

  it('si entró otra persona, su sesión reemplaza a la anterior con su agencia', async () => {
    const otra = { ...perfil, idUsuario: 'user_otro', idAgencia: '002' }
    api.getMe.mockResolvedValue(otra)
    await refreshSession()
    expect(useAuthStore.getState().user).toEqual(otra)
    expect(useEstadoAccesos.getState().agenciaCambiada).toBe(false)
    expect(cache.clear).toHaveBeenCalledOnce()
  })

  it.each([['002', true], ['001', false]])('otra pestaña eligió la agencia %s: avisa = %s', async (idAgencia, avisa) => {
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
    useEstadoAccesos.setState({ agenciaCambiada: !avisa })
    const detener = startSessionSync()
    const otraPestana = new BroadcastChannel('enquocoop-sesion')
    try {
      otraPestana.postMessage({ tipo: 'agencia-cambiada', idAgencia })
      // El canal entrega en orden: cuando llega el cierre, el mensaje anterior ya se atendió
      otraPestana.postMessage({ tipo: 'cerrada', motivo: null })
      await vi.waitFor(() => expect(useAuthStore.getState().status).toBe('anonymous'))
      expect(useEstadoAccesos.getState().agenciaCambiada).toBe(avisa)
    } finally {
      otraPestana.close()
      detener()
    }
  })

  it('avisa si el servidor rechaza guardar desde la agencia anterior', async () => {
    const adapter = vi.fn().mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code: 'CONTEXTO_AGENCIA_DESACTUALIZADO', detail: 'La agencia operativa cambio.' } }, config: { url: '/api/v1/clientes', method: 'post' } })
    await expect(apiClient.post('/api/v1/clientes', {}, { adapter })).rejects.toMatchObject({ status: 409, message: 'Cambió tu agencia de trabajo. Recarga la página y vuelve a intentarlo.' })
    expect(useEstadoAccesos.getState().agenciaCambiada).toBe(true)
  })

  it('cierra la sesión si /me confirma que el usuario ya no puede acceder', async () => {
    api.getMe.mockRejectedValue(new ApiError('Usuario inactivo', 403, 'USUARIO_NO_REGISTRADO'))
    await refreshSession()
    expect(useAuthStore.getState().status).toBe('anonymous')
    expect(cache.clear).toHaveBeenCalledOnce()
  })

  it('no consulta /me si no hay sesión iniciada', async () => {
    useAuthStore.getState().clearSession()
    await refreshSession()
    expect(api.getMe).not.toHaveBeenCalled()
  })

  it('una respuesta antigua no restaura la sesión después de cerrarla', async () => {
    let resolver!: (perfil: MeResponse) => void
    api.getMe.mockReturnValue(new Promise<MeResponse>((resolve) => { resolver = resolve }))
    const pendiente = refreshSession()
    useAuthStore.getState().clearSession()
    resolver(perfil)
    await pendiente
    expect(useAuthStore.getState().status).toBe('anonymous')
  })

  it('no entra en un bucle si /auth/me también devuelve 403', async () => {
    const adapter = vi.fn().mockRejectedValue({ isAxiosError: true, response: { status: 403, data: {} }, config: { url: '/api/v1/auth/me' } })
    await expect(apiClient.get('/api/v1/auth/me', { adapter })).rejects.toMatchObject({ status: 403 })
    expect(api.getMe).not.toHaveBeenCalled()
  })

  it('al pasar a otra cooperativa vacía la caché y no conserva la agencia de la anterior', async () => {
    api.getMe.mockResolvedValue({ ...perfil, idOrganizacion: 'org_otra', idAgencia: '002' })
    await refreshSession()
    expect(cache.clear).toHaveBeenCalledOnce()
    expect(useAuthStore.getState().user).toMatchObject({ idOrganizacion: 'org_otra', idAgencia: '002' })
  })

  it('al entrar sin recargar la página vacía lo que quedara de la sesión anterior', async () => {
    useAuthStore.getState().clearSession(null)
    api.getMe.mockResolvedValue({ ...perfil, idOrganizacion: 'org_otra' })
    await restoreSession()
    expect(cache.clear).toHaveBeenCalledOnce()
  })
})

describe('al abrir la aplicación', () => {
  const abrir = (error: unknown, status: 'restoring' | 'unavailable' = 'restoring') => {
    useAuthStore.setState({ status, user: null, motivoCierre: null })
    api.getMe.mockRejectedValueOnce(error)
    return restoreSession()
  }

  it.each([
    ['sin red', new ApiError('Sin red', null, 'network_error')],
    ['tiempo agotado', new ApiError('Tarde', null, 'tiempo_agotado')],
    ['el Worker sin backend', new ApiError('Caído', 502, 'BACKEND_NO_DISPONIBLE')],
    ['límite de peticiones', new ApiError('Espera', 429, 'http_429')],
    ['una página que no es del backend', new ApiError('Otra cosa', 200, 'respuesta_invalida')],
  ])('un corte (%s) no se confunde con una sesión cerrada', async (_nombre, error) => {
    await abrir(error)
    expect(useAuthStore.getState().status).toBe('unavailable')
  })

  it('un rechazo del servidor sí lleva al inicio de sesión', async () => {
    await abrir(new ApiError('Usuario inactivo', 403, 'USUARIO_INACTIVO'))
    expect(useAuthStore.getState().status).toBe('anonymous')
  })

  it('al reintentar entra si la sesión seguía abierta y, si no, pide iniciarla', async () => {
    await abrir(new ApiError('Sin red', null, 'network_error'))
    api.getMe.mockResolvedValueOnce(perfil)
    useEstadoAccesos.setState({ agenciaCambiada: true })
    await restoreSession()
    expect(useAuthStore.getState()).toMatchObject({ status: 'authenticated', user: perfil })
    expect(useEstadoAccesos.getState().agenciaCambiada).toBe(false)

    await abrir(new ApiError('Prohibido', 403, 'SIN_PERMISO'), 'unavailable')
    expect(useAuthStore.getState().status).toBe('anonymous')
  })

  it('un intento lento que falla no cierra la sesión que otro ya abrió', async () => {
    useAuthStore.getState().setSession(perfil)
    api.getMe.mockRejectedValueOnce(new ApiError('Sin red', null, 'network_error'))
    await restoreSession()
    expect(useAuthStore.getState().status).toBe('authenticated')
  })
})
