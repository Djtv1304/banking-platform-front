import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MeResponse } from '@/features/auth/api/auth.contract'

const api = vi.hoisted(() => ({ getMe: vi.fn() }))
vi.mock('@/features/auth/api/auth.api', () => ({ ...api, logout: vi.fn() }))

const perfilA: MeResponse = {
  idUsuario: 'user_a', nombre: 'Asesor A', email: 'a@example.invalid',
  idOrganizacion: 'org_a', roles: ['ASESOR'], permisos: [], idAgencia: '001',
}
const perfilB: MeResponse = { ...perfilA, idUsuario: 'user_b', nombre: 'Asesor B', idOrganizacion: 'org_b' }

/** Cada pestaña carga sus propios módulos (almacén, caché y canal); solo comparten el BroadcastChannel */
async function abrirPestana() {
  vi.resetModules()
  const sesion = await import('@/features/auth/session')
  const { useAuthStore } = await import('@/features/auth/store/auth.store')
  const cache = { clear: vi.fn() }
  sesion.registerAuthHandlers(cache)
  return { sesion, store: useAuthStore, cache, cerrar: sesion.startSessionSync() }
}

describe('AIS-I09.3 · dos pestañas y dos cooperativas (#1016)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('si la segunda pestaña entra con otra cooperativa, la primera suelta lo anterior sin recargarse', async () => {
    vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { href: 'http://localhost/' } }))
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))

    api.getMe.mockResolvedValue(perfilA)
    const primera = await abrirPestana()
    await primera.sesion.restoreSession()
    expect(primera.store.getState().user?.idOrganizacion).toBe('org_a')

    // La cookie se reemplaza sin «Cerrar sesión» y una pestaña nueva entra como la otra cooperativa
    api.getMe.mockResolvedValue(perfilB)
    const segunda = await abrirPestana()
    try {
      await segunda.sesion.restoreSession()
      await vi.waitFor(() => expect(primera.store.getState().user?.idOrganizacion).toBe('org_b'))
      expect(primera.cache.clear).toHaveBeenCalled()
    } finally {
      primera.cerrar()
      segunda.cerrar()
    }
  })
})
