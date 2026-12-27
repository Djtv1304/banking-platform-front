import { afterEach, describe, expect, it, vi } from 'vitest'

import { borrarCierrePendiente, leerCierrePendiente } from '@/features/auth/lib/cierre-pendiente'
import { restoreSession } from '@/features/auth/session'
import { ApiError, apiClient } from '@/shared/api'

describe('sesión de una organización sin entidad activa', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  it('cierra en WorkOS y conserva el aviso aunque /login ya lo hubiera borrado', async () => {
    const guardado = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (clave: string) => guardado.get(clave) ?? null,
      setItem: (clave: string, valor: string) => guardado.set(clave, valor),
      removeItem: (clave: string) => guardado.delete(clave),
    })
    const location = { pathname: '/cuentas', search: '', href: '' }
    vi.stubGlobal('window', { location })
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError('No autorizada', 403, 'ORGANIZACION_NO_AUTORIZADA'))
    vi.spyOn(apiClient, 'post').mockImplementation(async () => {
      borrarCierrePendiente()
      return { data: { logoutUrl: 'https://example.invalid/salir' } }
    })

    await restoreSession()

    expect(location.href).toBe('https://example.invalid/salir')
    expect(leerCierrePendiente()).toEqual({ motivo: 'ORGANIZACION_NO_AUTORIZADA', returnTo: '/cuentas' })
  })
})
