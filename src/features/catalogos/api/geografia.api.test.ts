import { afterEach, describe, expect, it, vi } from 'vitest'

import { getCantones, getParroquias } from '@/features/catalogos/api/catalogos.api'
import { apiClient } from '@/shared/api'

const canton = {
  codigo: '0101', nombre: 'Cantón sintético', edicion: 2025,
  vigenciaDesde: '2026-01-01', vigenciaHasta: null,
}

afterEach(() => vi.restoreAllMocks())

describe('catálogo geográfico', () => {
  it('consulta las parroquias con el código oficial como cadena, incluidos los ceros iniciales', async () => {
    const parroquia = { ...canton, codigo: '010151' }
    const get = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ status: 200, data: [canton] })
      .mockResolvedValueOnce({ status: 200, data: [parroquia] })
    await expect(getCantones()).resolves.toEqual([canton])
    await expect(getParroquias(canton.codigo)).resolves.toEqual([parroquia])
    expect(get.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/catalogos/cantones', '/api/v1/catalogos/cantones/0101/parroquias',
    ])
  })

  it('rechaza una respuesta con fecha inválida antes de renderizarla', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      status: 200, data: [{ ...canton, vigenciaDesde: '2026-02-30' }],
    })
    await expect(getCantones()).rejects.toMatchObject({ status: 200, code: 'respuesta_invalida' })
  })
})
