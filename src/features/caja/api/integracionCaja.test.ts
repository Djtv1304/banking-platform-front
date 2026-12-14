import { beforeEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { consultarCajasFisicas, consultarCuentaDestino, consultarJornadas, registrarTransferencia, solicitarLimiteEfectivo } from '@/features/caja/api/caja.api'
import { cancelarValor } from '@/features/parametros/api/parametros.api'

vi.mock('@/shared/api', async importOriginal => {
  const original = await importOriginal<typeof import('@/shared/api')>()
  return { ...original, apiClient: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }
})

const pendiente = { idSolicitud: 3, estado: 'Pendiente', requiereAprobacion: true }
const transferencia = { idCuenta: 5, numeroCuentaDestino: '00082', monto: 28.5, registroUnico: 'ABCDEFGHI123', idClientePresentante: 9, tipoDocumentoVerificado: 'CED', numeroDocumentoVerificado: '1234567890' }
const comprobante = { idTransaccion: 3, numeroComprobante: 'VEN-03', estado: 'Completada', monto: 28.5 }

beforeEach(() => vi.resetAllMocks())

describe('contratos de Caja y D10', () => {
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

  it('distingue cancelación directa y aprobación pendiente por respuesta', async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ status: 204 }).mockResolvedValueOnce({ status: 202, data: pendiente })
      .mockResolvedValueOnce({ status: 202, data: {} })
    await expect(cancelarValor('CLAVE', 5, null)).resolves.toEqual({ tipo: 'cancelado' })
    await expect(cancelarValor('CLAVE', 5, '003')).resolves.toEqual({ tipo: 'pendiente', ...pendiente })
    expect(apiClient.delete).toHaveBeenLastCalledWith('/api/v1/parametros/CLAVE/valores/5', { params: { idAgencia: '003' } })
    await expect(cancelarValor('CLAVE', 5, null)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('consulta el titular enmascarado sin convertir el número de destino', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ status: 200, data: { titularEnmascarado: 'A*** B***' } })
    await expect(consultarCuentaDestino('00082')).resolves.toEqual({ titularEnmascarado: 'A*** B***' })
    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/caja/cuentas-destino/consulta', { numeroCuentaDestino: '00082' })
  })

  it.each([200, 201, 202])('interpreta la respuesta de transferencia %i', async status => {
    vi.mocked(apiClient.post).mockResolvedValue({ status, data: status === 202 ? pendiente : comprobante })
    await expect(registrarTransferencia(8, transferencia)).resolves.toEqual(status === 202
      ? { tipo: 'solicitud', solicitud: pendiente } : { tipo: 'comprobante', comprobante })
    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/caja/jornadas/8/transferencias', transferencia)
  })
})
