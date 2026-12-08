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
    expect(espejo).toMatchObject({ tipo: 'aplicado', espejo: { idTransaccion: 42, idTransaccionRelacionada: 41 } })
  })

  it('con E7-08 el reverso queda pendiente de aprobación (202)', async () => {
    post.mockResolvedValue({ data: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true }, status: 202 })
    await expect(reversarTransaccion(41, { motivo: 'x' })).resolves.toEqual({ tipo: 'solicitado', idSolicitud: 77 })
  })

  it('si el reverso quedó hecho pero la respuesta no se lee, no falla', async () => {
    post.mockResolvedValue({ data: { inesperado: true }, status: 201 })
    await expect(reversarTransaccion(41, { motivo: 'x' })).resolves.toEqual({ tipo: 'aplicado', espejo: null })
  })

  it('el motivo es obligatorio y llega hasta 300 caracteres', () => {
    expect(reversoSchema.safeParse({ motivo: '   ' }).success).toBe(false)
    expect(reversoSchema.safeParse({ motivo: 'a'.repeat(300) }).success).toBe(true)
    expect(reversoSchema.safeParse({ motivo: 'a'.repeat(301) }).success).toBe(false)
  })
})
