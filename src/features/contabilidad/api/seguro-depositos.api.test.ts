import { beforeEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { obtenerSeguroDepositos } from '@/features/contabilidad/api/seguro-depositos.api'
import { seguroDePrueba } from '@/features/contabilidad/lib/seguro-depositos.fixture'

describe('API del seguro de depósitos', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('consulta el cálculo del mes', async () => {
    const datos = seguroDePrueba()
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: datos, status: 200 })
    await expect(obtenerSeguroDepositos({ anio: 2026, mes: 11 })).resolves.toEqual(datos)
    expect(get).toHaveBeenCalledWith('/api/v1/contabilidad/periodos/2026/11/seguro-depositos')
  })

  it('rechaza una respuesta que no cumple el contrato', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { ...seguroDePrueba(), base: null }, status: 200 })
    await expect(obtenerSeguroDepositos({ anio: 2026, mes: 11 })).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
