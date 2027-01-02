import { beforeEach, describe, expect, it, vi } from 'vitest'

import { generarCalendario, obtenerCalendario } from '@/features/contabilidad/api/calendario-anual.api'

const cliente = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/api', async (original) => ({ ...(await original<object>()), apiClient: cliente }))

describe('calendario anual', () => {
  beforeEach(() => vi.resetAllMocks())

  it('consulta y genera el año pedido', async () => {
    const estado = { ultimaFecha: '2027-12-31', siguienteAnio: 2028, feriadosNacionales: 11, impedimento: null }
    const hecho = { anio: 2028, dias: 366, diasContables: 250, diasFeriados: 11, periodos: 12 }
    cliente.get.mockResolvedValue({ data: estado, status: 200 })
    cliente.post.mockResolvedValue({ data: hecho, status: 201 })
    await expect(obtenerCalendario()).resolves.toEqual(estado)
    await expect(generarCalendario(2028)).resolves.toEqual(hecho)
    expect(cliente.post).toHaveBeenCalledWith('/api/v1/contabilidad/calendario/2028')
  })

  it('rechaza una respuesta con otra forma', async () => {
    cliente.get.mockResolvedValue({ data: { ultimaFecha: 'ayer' }, status: 200 })
    await expect(obtenerCalendario()).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
