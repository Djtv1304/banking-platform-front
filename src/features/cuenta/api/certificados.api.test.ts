import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

import { emitirCopiaCertificado, listarCertificados } from '@/features/cuenta/api/certificados.api'
import { apiClient } from '@/shared/api'

const get = vi.mocked(apiClient.get)
const post = vi.mocked(apiClient.post)
const ruta = '/api/v1/cuentas/501/certificados-aportacion'

beforeEach(() => { get.mockReset(); post.mockReset() })

describe('certificados de aportación (GOB-I02)', () => {
  it('lee el libro con su historial', async () => {
    const libro = [{
      idCertificado: 3, numero: 'CA-00000003', motivo: 'NS', monto: '20.00', fechaEmision: '2026-12-29', estado: 'ANULADO',
      movimientos: [
        { tipo: 'EMISION', motivo: 'NS', fechaUtc: '2026-12-29T15:00:00' },
        { tipo: 'ANULACION', motivo: null, fechaUtc: '2026-12-29T16:00:00' },
      ],
    }]
    get.mockResolvedValue({ status: 200, data: libro })
    await expect(listarCertificados(501)).resolves.toEqual(libro)
    expect(get).toHaveBeenCalledWith(ruta)
  })

  it('la copia es un POST y solo acepta un PDF', async () => {
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
    post.mockResolvedValueOnce({ status: 200, data: pdf })
    await expect(emitirCopiaCertificado(501, 3)).resolves.toBe(pdf)
    expect(post).toHaveBeenCalledWith(`${ruta}/3/copias`, undefined, { responseType: 'blob' })
    post.mockResolvedValueOnce({ status: 200, data: new Blob(['<html>'], { type: 'text/html' }) })
    await expect(emitirCopiaCertificado(501, 3)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
