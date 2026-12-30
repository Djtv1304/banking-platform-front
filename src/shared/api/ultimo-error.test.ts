import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'

import { apiClient } from '@/shared/api/client'
import { fijarUltimoError, ultimoError } from '@/shared/api/ultimo-error'

const TRAZA = '3a31454c-da47-4d91-86c2-f42ba73d02e4'

function responder(status: number) {
  return async (config: InternalAxiosRequestConfig) => {
    const response = { data: status < 400 ? {} : { code: 'X', traceId: TRAZA }, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('fallo', 'ERR', config, null, response)
    return response
  }
}

describe('E0-13 · código de soporte de la última escritura rechazada', () => {
  afterEach(() => fijarUltimoError(null))

  it('lo guarda al fallar una escritura y lo quita cuando la siguiente sale bien', async () => {
    await expect(apiClient.post('/x', {}, { adapter: responder(409) })).rejects.toThrow()
    expect(ultimoError()?.traceId).toBe(TRAZA)
    await apiClient.post('/x', {}, { adapter: responder(200) })
    expect(ultimoError()).toBeNull()
  })

  it('no lo muestra por una lectura ni por una sesión vencida', async () => {
    await expect(apiClient.get('/x', { adapter: responder(404) })).rejects.toThrow()
    await expect(apiClient.post('/x', {}, { adapter: responder(401) })).rejects.toThrow()
    expect(ultimoError()).toBeNull()
  })
})
