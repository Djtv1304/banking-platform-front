import { describe, expect, it } from 'vitest'
import { AxiosHeaders, type AxiosResponse } from 'axios'
import { recibirArchivo } from '@/shared/api/exportacion'
import { ApiError } from '@/shared/api/errors'

function respuesta(data: unknown, status = 202, tipo = 'application/json') {
  return Promise.resolve<AxiosResponse<unknown>>({
    data, status, statusText: '', headers: { 'content-type': tipo }, config: { headers: new AxiosHeaders() },
  })
}

describe('SEG-I07 · autorización de exportación', () => {
  const pendiente = { idSolicitud: 31, requiereAprobacion: true, estado: 'Pendiente' }
  const json = JSON.stringify(pendiente)
  it.each([pendiente, json, new Blob([json])])('retiene un 202 sin descargar (%#)', async data => {
    await expect(recibirArchivo(respuesta(data))).rejects.toMatchObject({ idSolicitud: 31 })
  })
  it.each([{}, '<html>', { ...pendiente, idSolicitud: 0 }, { ...pendiente, estado: 'Ejecutada' }])('rechaza un 202 inválido (%#)', async data => {
    await expect(recibirArchivo(respuesta(data))).rejects.toBeInstanceOf(ApiError)
  })
  it('preserva los bytes de un PDF y descarta entregas de otra sesión', async () => {
    const pdf = new Blob(['SEG-qa'])
    const res = respuesta(pdf, 200, 'application/pdf')
    expect((await recibirArchivo(res)).data).toBe(pdf)
    await expect(recibirArchivo(res, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('conserva la traza del 429 sin reintentar', async () => {
    const error = new ApiError('', 429, 'EXPORTACION_FRECUENTE', [], 'qa-traza-429')
    await expect(recibirArchivo(Promise.reject(error))).rejects.toBe(error)
  })
})
