import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ApiError } from '@/shared/api'

const captured = vi.hoisted(() => ({
  handler: null as ((error: ApiError) => void) | null,
  prohibido: null as ((url?: string) => Promise<void>) | null,
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  setUnauthorizedHandler: (h: (error: ApiError) => void) => {
    captured.handler = h
  },
  setForbiddenHandler: (h: (url?: string) => Promise<void>) => {
    captured.prohibido = h
  },
}))

import { ApiError as Error401 } from '@/shared/api'
import { registerAuthHandlers } from '@/features/auth/session'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { meResponseSchema, type MeResponse } from '@/features/auth/api/auth.contract'

const perfil: MeResponse = {
  idUsuario: 'user_demo', nombre: 'Operador demo', email: 'operador@example.invalid',
  idOrganizacion: 'org_demo', roles: ['ADMIN'], permisos: [], idAgencia: '001',
}
const no401 = (code: string) => new Error401('Sesión terminada', 401, code)

it('lee nombre de agencia y fecha UTC del ingreso anterior con despliegues compatibles', () => {
  expect(meResponseSchema.parse(perfil)).toEqual(perfil)
  const actualizado = { ...perfil, nombreAgencia: 'Matriz', ultimaConexion: '2026-12-11T17:00:00Z' }
  expect(meResponseSchema.parse(actualizado)).toEqual(actualizado)
})

describe('registerAuthHandlers', () => {
  const queryClient = { clear: vi.fn() }
  beforeEach(() => {
    vi.clearAllMocks()
    captured.handler = null
    useAuthStore.getState().setSession(perfil)
    registerAuthHandlers(queryClient)
  })

  it('ante un 401 cierra la sesión local, vacía la caché y guarda el motivo para /login', () => {
    captured.handler?.(no401('SESION_INACTIVA'))
    expect(useAuthStore.getState()).toMatchObject({ status: 'anonymous', user: null, motivoCierre: 'SESION_INACTIVA' })
    expect(queryClient.clear).toHaveBeenCalledOnce()
  })

  it.each(['SESION_EXPIRADA', 'SESION_REVOCADA'])('conserva el motivo %s', (code) => {
    captured.handler?.(no401(code))
    expect(useAuthStore.getState().motivoCierre).toBe(code)
  })

  it('NO_AUTENTICADO es un login normal, sin aviso', () => {
    captured.handler?.(no401('NO_AUTENTICADO'))
    expect(useAuthStore.getState()).toMatchObject({ status: 'anonymous', motivoCierre: null })
  })

  it('un 401 posterior sin cookie (NO_AUTENTICADO) no borra el motivo del primero', () => {
    captured.handler?.(no401('SESION_REVOCADA'))
    captured.handler?.(no401('NO_AUTENTICADO'))
    expect(useAuthStore.getState().motivoCierre).toBe('SESION_REVOCADA')
  })
})

it('PAR-I06: un 403 vuelve a pedir los encargos, salvo que venga de esa misma consulta', async () => {
  const cache = { clear: vi.fn(), invalidateQueries: vi.fn(async () => {}) }
  registerAuthHandlers(cache)
  // /me como URL para no releer la sesión en la prueba
  await captured.prohibido?.('/api/v1/auth/me')
  expect(cache.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['auth', 'encargos-vigentes'] })
  cache.invalidateQueries.mockClear()
  await captured.prohibido?.('/api/v1/organizacion/encargos/mios-vigentes').catch(() => {})
  expect(cache.invalidateQueries).not.toHaveBeenCalled()
})
