import { afterEach, beforeEach, expect, it } from 'vitest'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'

import { registerAuthHandlers, refreshSession, restoreSession } from '@/features/auth/session'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { apiClient, limpiarContextoAgencia } from '@/shared/api'

// Con getMe real: es quien fija la agencia que acompaña a las escrituras
const original = apiClient.defaults.adapter
const escrituras: InternalAxiosRequestConfig[] = []
let perfil = { idOrganizacion: 'org_a', idAgencia: '001' }
const adapter: AxiosAdapter = async (config) => {
  if (config.method !== 'get') escrituras.push(config)
  const data = { idUsuario: 'user_demo', nombre: 'Operador', email: 'op@example.invalid', roles: ['ADMIN'], permisos: [], ...perfil }
  return { data, status: 200, statusText: 'OK', headers: {}, config }
}
const agenciaEnviada = async () => {
  await apiClient.post('/prueba-local', {})
  return escrituras.at(-1)?.headers.get('X-Agencia-Contexto')
}

beforeEach(() => {
  escrituras.length = 0
  perfil = { idOrganizacion: 'org_a', idAgencia: '001' }
  apiClient.defaults.adapter = adapter
  limpiarContextoAgencia()
  registerAuthHandlers({ clear: () => {} })
})
afterEach(() => { apiClient.defaults.adapter = original; limpiarContextoAgencia() })

it.each(['restoring', 'anonymous', 'unavailable'] as const)('tras entrar desde %s las escrituras llevan la agencia', async (status) => {
  useAuthStore.setState({ status, user: null })
  await restoreSession()
  expect(await agenciaEnviada()).toBe('001')
})

it('al pasar a otra cooperativa las escrituras llevan su agencia', async () => {
  useAuthStore.setState({ status: 'restoring', user: null })
  await restoreSession()
  perfil = { idOrganizacion: 'org_b', idAgencia: '007' }
  await refreshSession()
  expect(await agenciaEnviada()).toBe('007')
})
