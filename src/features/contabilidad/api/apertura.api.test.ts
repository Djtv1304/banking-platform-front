import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import { confirmarInicioDesdeCero, obtenerEstadoApertura } from '@/features/contabilidad/api/apertura.api'

describe('API de la apertura contable (E4-08)', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('consulta si falta el inicio de la contabilidad', async () => {
    const estado = { asientoRegistrado: false, inicioConfirmado: false, requerida: true }
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: estado, status: 200 })
    await expect(obtenerEstadoApertura()).resolves.toEqual(estado)
    expect(get).toHaveBeenCalledWith('/api/v1/contabilidad/apertura')
  })

  it('rechaza una respuesta sin la forma del contrato', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { requerida: 'si' }, status: 200 })
    await expect(obtenerEstadoApertura()).rejects.toBeInstanceOf(ApiError)
  })

  it('confirma el inicio desde cero sin cuerpo', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: '', status: 204 })
    await expect(confirmarInicioDesdeCero()).resolves.toBeUndefined()
    expect(post).toHaveBeenCalledWith('/api/v1/contabilidad/apertura/confirmacion')
  })
})
