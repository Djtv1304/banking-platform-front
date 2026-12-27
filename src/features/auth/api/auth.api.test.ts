import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { guardarAtajos, obtenerAtajos } from '@/features/auth/api/auth.api'

afterEach(() => vi.restoreAllMocks())

describe('accesos rápidos del inicio (/auth/atajos)', () => {
  it('lee la lista del campo `atajos` que devuelve el backend', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { atajos: ['reportes', 'buscar-cliente'], maximo: 12 } })
    await expect(obtenerAtajos()).resolves.toEqual(['reportes', 'buscar-cliente'])
    expect(get.mock.calls[0]?.[0]).toBe('/api/v1/auth/atajos')
  })

  it('guarda solo el campo `atajos`: el backend rechaza cualquier otro', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({ data: undefined })
    await guardarAtajos(['reportes'])
    expect(put).toHaveBeenCalledExactlyOnceWith('/api/v1/auth/atajos', { atajos: ['reportes'] })
  })

  it('no envía una lista repetida', async () => {
    const put = vi.spyOn(apiClient, 'put')
    await expect(guardarAtajos(['reportes', 'reportes'])).rejects.toThrow()
    expect(put).not.toHaveBeenCalled()
  })
})
