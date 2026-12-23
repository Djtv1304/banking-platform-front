import { afterEach, beforeEach, expect, it } from 'vitest'
import { AxiosError, type AxiosAdapter } from 'axios'

import { apiClient } from '@/shared/api/client'

const adapterOriginal = apiClient.defaults.adapter
let tiempo: number | undefined
const responde: AxiosAdapter = async (config) => {
  tiempo = config.timeout
  return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
}
beforeEach(() => { tiempo = undefined; apiClient.defaults.adapter = responde })
afterEach(() => { apiClient.defaults.adapter = adapterOriginal })

it('una lectura espera un minuto', async () => {
  await apiClient.get('/prueba-local')
  expect(tiempo).toBe(60_000)
})

it.each([
  ['una escritura', () => apiClient.post('/prueba-local', {})],
  ['una descarga', () => apiClient.get('/prueba-local', { responseType: 'blob' })],
  ['una exportación en texto', () => apiClient.get('/prueba-local', { responseType: 'text' })],
])('%s espera más que los 230 s con que corta Azure', async (_nombre, pedir) => {
  await pedir()
  expect(tiempo).toBeGreaterThan(230_000)
})

it('respeta el tiempo que fija cada petición', async () => {
  await apiClient.get('/prueba-local', { timeout: 5_000 })
  expect(tiempo).toBe(5_000)
})

it('pide a Axios distinguir el tiempo agotado y sigue leyendo JSON', async () => {
  apiClient.defaults.adapter = async (config) => {
    expect(config.transitional?.clarifyTimeoutError).toBe(true)
    return { data: '{"a":1}', status: 200, statusText: 'OK', headers: {}, config }
  }
  expect((await apiClient.get('/prueba-local')).data).toEqual({ a: 1 })
  apiClient.defaults.adapter = async (config) => { throw new AxiosError('timeout', AxiosError.ETIMEDOUT, config) }
  await expect(apiClient.post('/prueba-local', {})).rejects.toMatchObject({ status: null, code: 'tiempo_agotado' })
})
