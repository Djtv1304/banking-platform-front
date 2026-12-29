import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import { consultarCajasFisicas, consultarCuentaDestino, consultarJornadas, mensajeErrorAporte, mensajeErrorRedencion, obtenerCertificadosVentanilla, operacionSinConfirmar, registrarAporte, registrarRetiro, registrarTransferencia, solicitarLimiteEfectivo } from '@/features/caja/api/caja.api'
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

  it('distingue la transferencia que espera al cliente de la que espera una aprobación', async () => {
    const operacion = { idOperacion: 12, estado: 'PendienteCliente', vence: '2026-12-30T10:15:00-05:00', requiereConfirmacionCliente: true }
    vi.mocked(apiClient.post).mockResolvedValue({ status: 202, data: operacion })
    await expect(registrarTransferencia(8, transferencia)).resolves.toEqual({ tipo: 'espera', operacion })
    // Las demás operaciones de ventanilla no la reconocen
    await expect(registrarRetiro(8, { ...transferencia, desglose: [] })).rejects.toMatchObject({ code: 'sin_confirmar' })
  })

  it.each([
    ['vacía', {}],
    ['sin vencimiento', { idOperacion: 12, estado: 'PendienteCliente', requiereConfirmacionCliente: true }],
    ['con otro estado', { idOperacion: 12, estado: 'Confirmada', vence: '2026-12-30T10:15:00-05:00', requiereConfirmacionCliente: true }],
    ['con una fecha ilegible', { idOperacion: 12, estado: 'PendienteCliente', vence: 'mañana', requiereConfirmacionCliente: true }],
  ])('una transferencia aceptada con respuesta %s queda sin confirmar', async (_, data) => {
    vi.mocked(apiClient.post).mockResolvedValue({ status: 202, data })
    await expect(registrarTransferencia(8, transferencia)).rejects.toMatchObject({ status: 202, code: 'sin_confirmar' })
  })

  it.each(['OPERACION_RECHAZADA_POR_CLIENTE', 'OPERACION_EXPIRADA', 'OPERACION_NO_COMPLETADA'])('conserva el código %s y no lo toma por incierto', async code => {
    vi.mocked(apiClient.post).mockRejectedValue(new ApiError('Fallo', 409, code))
    const error: unknown = await registrarTransferencia(8, transferencia).catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 409, code })
    expect(operacionSinConfirmar(error)).toBe(false)
  })
})

describe('aportes a certificados y pago de su redención (E7-10)', () => {
  const aporte = { idCuenta: 5, monto: 28.5, desglose: [{ idDenominacion: 1, cantidad: 1 }], depositante: { rol: 'Titular' as const, idCliente: 9 }, registroUnico: 'ABCDEFGHI123' }
  const pago = { idCuenta: 5, monto: 28.5, desglose: aporte.desglose, idClientePresentante: 9, tipoDocumentoVerificado: 'CED', numeroDocumentoVerificado: '1234567890', idRedencion: 12, registroUnico: 'ABCDEFGHI123' }

  it('consulta el tope y la redención por pagar de la cuenta', async () => {
    const data = { estado: 'ACTIVA', minimoPrimerAporte: 20, montoAdicionalPermitido: null, redencionPorPagar: { idRedencion: 12, montoAutorizado: 28.5 } }
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data })
    await expect(obtenerCertificadosVentanilla(5)).resolves.toMatchObject(data)
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/caja/cuentas/5/certificados', { signal: undefined })
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: { estado: 'ACTIVA' } })
    await expect(obtenerCertificadosVentanilla(5)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it.each([200, 201, 202])('interpreta la respuesta del aporte y del pago %i', async status => {
    vi.mocked(apiClient.post).mockResolvedValue({ status, data: status === 202 ? pendiente : comprobante })
    const esperado = status === 202 ? { tipo: 'solicitud', solicitud: pendiente } : { tipo: 'comprobante', comprobante }
    await expect(registrarAporte(8, aporte)).resolves.toEqual(esperado)
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/caja/jornadas/8/aportes', aporte)
    await expect(registrarRetiro(8, pago)).resolves.toEqual(esperado)
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/caja/jornadas/8/retiros', pago)
  })

  it('no da por registrado un aporte sin comprobante', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ status: 204 })
    await expect(registrarAporte(8, aporte)).rejects.toMatchObject({ code: 'sin_confirmar' })
  })

  it('dice el monto permitido y deja los demás errores a su operación', () => {
    const tope = new ApiError('Fallo', 422, 'TOPE_APORTES_EXCEDIDO', [], undefined, ['Monto permitido: USD 80.00'])
    expect(mensajeErrorAporte(tope, 'registrar el aporte', true)).toBe('El aporte supera el tope de la cuenta. Monto permitido: USD 80.00.')
    const distinto = new ApiError('Fallo', 422, 'MONTO_REDENCION_DISTINTO')
    expect(mensajeErrorRedencion(distinto, 'registrar el pago', true)).toBe('El monto autorizado de la redención cambió. Vuelve a editar para ver el vigente.')
    const ajeno = new ApiError('Fallo', 503, 'OTRO')
    expect(mensajeErrorAporte(ajeno, 'registrar el aporte', true)).not.toBe('')
  })
})
