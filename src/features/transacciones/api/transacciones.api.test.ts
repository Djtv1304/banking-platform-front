import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

import { apiClient } from '@/shared/api'
import { reversoSchema } from '@/features/transacciones/api/transacciones.contract'
import { reversarTransaccion } from '@/features/transacciones/api/transacciones.api'

const post = vi.mocked(apiClient.post)

beforeEach(() => post.mockReset())

describe('reverso (TRX-03)', () => {
  it('envía el motivo recortado y devuelve la transacción espejo', async () => {
    post.mockResolvedValue({ data: { idTransaccion: 42, tipoOperacion: 'Reverso', idTransaccionRelacionada: 41, estado: 'Completada' }, status: 201 })
    const body = reversoSchema.parse({ motivo: '  Monto equivocado  ' })
    const espejo = await reversarTransaccion(41, body)
    expect(post).toHaveBeenCalledWith('/api/v1/transacciones/41/reverso', { motivo: 'Monto equivocado' })
    expect(espejo).toMatchObject({ idTransaccion: 42, idTransaccionRelacionada: 41 })
  })

  it('si el reverso quedó hecho pero la respuesta no se lee, no falla', async () => {
    post.mockResolvedValue({ data: { inesperado: true }, status: 201 })
    await expect(reversarTransaccion(41, { motivo: 'x' })).resolves.toBeNull()
  })

  it('el motivo es obligatorio y llega hasta 500 caracteres', () => {
    expect(reversoSchema.safeParse({ motivo: '   ' }).success).toBe(false)
    expect(reversoSchema.safeParse({ motivo: 'a'.repeat(500) }).success).toBe(true)
    expect(reversoSchema.safeParse({ motivo: 'a'.repeat(501) }).success).toBe(false)
  })
})
