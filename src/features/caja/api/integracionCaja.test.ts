import { beforeEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { consultarCajasFisicas, consultarJornadas, solicitarLimiteEfectivo } from '@/features/caja/api/caja.api'

vi.mock('@/shared/api', async importOriginal => {
  const original = await importOriginal<typeof import('@/shared/api')>()
  return { ...original, apiClient: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }
})

const pendiente = { idSolicitud: 3, estado: 'Pendiente', requiereAprobacion: true }

beforeEach(() => vi.resetAllMocks())

describe('contratos de Caja', () => {
  it('consulta cajas inactivas por agencia e interpreta el mínimo opcional', async () => {
    const caja = { idCajaFisica: 7, estado: false, montoMinimoApertura: null, limiteEfectivoCaja: 200 }
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: [caja] })
    await expect(consultarCajasFisicas({ activa: false, idAgencia: '002' })).resolves.toEqual([caja])
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/caja/cajas-fisicas', { params: { activa: false, idAgencia: '002' }, signal: undefined })
  })

  it('deja paginación y filtros de jornadas al servidor', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: { items: [], page: 2, pageSize: 20, total: 22 } })
    const params = { estado: 'CERRADA', page: 2, pageSize: 20, desde: '2026-12-01' }
    await expect(consultarJornadas(params)).resolves.toMatchObject({ page: 2, total: 22 })
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/caja/jornadas', { params, signal: undefined })
  })

  it('envía solo el importe y exige la aceptación de la solicitud de cambio', async () => {
    vi.mocked(apiClient.put).mockResolvedValueOnce({ status: 202, data: pendiente }).mockResolvedValueOnce({ status: 204 })
    await expect(solicitarLimiteEfectivo(7, 1000.5)).resolves.toEqual(pendiente)
    expect(apiClient.put).toHaveBeenCalledWith('/api/v1/caja/cajas-fisicas/7/limite-efectivo', { limiteEfectivoCaja: 1000.5 })
    await expect(solicitarLimiteEfectivo(7, 1000.5)).rejects.toMatchObject({ status: 204, code: 'sin_confirmar' })
  })

})
