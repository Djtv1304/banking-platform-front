import { beforeEach, describe, expect, it, vi } from 'vitest'

import { comprobarIntegridad, simularEntregaComprobante } from '@/features/caja/lib/verificacion-comprobante'

const { post } = vi.hoisted(() => ({ post: vi.fn() }))
vi.mock('@/shared/api', () => ({ apiClient: { post } }))

describe('Comprobantes verificables en ventanilla', () => {
  beforeEach(() => post.mockReset())

  it('envía el código y la huella JSON; al cambiar el PDF cambia la huella', async () => {
    const codigo = '1234567890ABCDEF1234567890ABCDEF'
    post.mockResolvedValueOnce({ data: { valido: true } }).mockResolvedValueOnce({ data: { valido: false } })
    expect(await comprobarIntegridad(codigo, new Blob(['%PDF-original']))).toBe(true)
    expect(await comprobarIntegridad(codigo, new Blob(['%PDF-alterado']))).toBe(false)
    expect(post).toHaveBeenNthCalledWith(1, '/api/v1/transacciones/comprobantes/verificar', {
      codigo, sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
    })
    expect(post.mock.calls[1][1].sha256).not.toBe(post.mock.calls[0][1].sha256)
  })

  it('usa el canal de simulación y valida el resultado explícito', async () => {
    post.mockResolvedValueOnce({ data: { estado: 'SIMULADO' } })
    await expect(simularEntregaComprobante(18)).resolves.toEqual({ estado: 'SIMULADO' })
    expect(post).toHaveBeenCalledWith('/api/v1/transacciones/18/comprobante/envio-simulado')
    post.mockResolvedValueOnce({ data: { estado: 'ENVIADO' } })
    await expect(simularEntregaComprobante(18)).rejects.toThrow()
  })
})
