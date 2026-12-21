import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn() },
}))

import { ApiError, apiClient } from '@/shared/api'
import { mensajeErrorCaja, obtenerComprobante } from '@/features/caja/api/caja.api'
import { mostrarPdf } from '@/features/caja/lib/comprobante'
import { tieneComprobante } from '@/features/caja/lib/formato'

const get = vi.mocked(apiClient.get)
const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' })

beforeEach(() => {
  get.mockReset()
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:comprobante')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('comprobante de ventanilla (E7-07)', () => {
  it('mantiene el archivo original cuando el tipo PDF incluye parámetros', async () => {
    const original = new Blob(['%PDF-1.7'], { type: 'application/pdf; charset=binary' })
    get.mockResolvedValue({ data: original, status: 200 })
    await expect(obtenerComprobante(41)).resolves.toBe(original)
  })

  it('pide el PDF de la transacción como archivo', async () => {
    get.mockResolvedValue({ data: pdf, status: 200 })
    await expect(obtenerComprobante(41)).resolves.toBe(pdf)
    expect(get).toHaveBeenCalledWith('/api/v1/transacciones/41/comprobante', { responseType: 'blob' })
  })

  it('rechaza una respuesta que no es PDF', async () => {
    get.mockResolvedValue({ data: new Blob(['<html>'], { type: 'text/html' }), status: 200 })
    await expect(obtenerComprobante(41)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('explica por qué no se pudo imprimir', () => {
    expect(mensajeErrorCaja(new ApiError('x', 409, 'COMPROBANTE_NO_DISPONIBLE'), 'imprimir comprobantes')).toBe('Esta operación no tiene comprobante.')
    expect(mensajeErrorCaja(new ApiError('x', 404, 'TRANSACCION_NO_ENCONTRADA'), 'imprimir comprobantes')).toContain('tu jornada')
    expect(mensajeErrorCaja(new ApiError('x', 403, 'SIN_PERMISO'), 'imprimir comprobantes')).toBe('Tu rol no tiene permiso para imprimir comprobantes.')
  })

  it('abre el PDF en la pestaña nueva, sin acceso de vuelta a la app, y libera la URL', () => {
    vi.useFakeTimers()
    const pestana = { closed: false, opener: {}, location: { href: '' } } as unknown as Window
    mostrarPdf(pdf, pestana, 'comprobante-41.pdf')
    expect(pestana.location.href).toBe('blob:comprobante#zoom=page-width')
    expect(URL.createObjectURL).toHaveBeenCalledWith(pdf)
    expect(pestana.opener).toBeNull()
    vi.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:comprobante')
  })

  it('si el navegador bloqueó la pestaña, descarga el archivo', () => {
    const enlace = { href: '', download: '', click: vi.fn() }
    vi.stubGlobal('document', { createElement: vi.fn(() => enlace) })
    mostrarPdf(pdf, null, 'comprobante-41.pdf')
    expect(enlace).toMatchObject({ href: 'blob:comprobante', download: 'comprobante-41.pdf' })
    expect(enlace.click).toHaveBeenCalled()
  })

  it('sólo el depósito y el retiro con transacción tienen comprobante', () => {
    const tipos = [
      { idTipoMovimientoCaja: 1, codigo: 'DEPOSITO', descripcion: 'Depósito', naturaleza: 'I' },
      { idTipoMovimientoCaja: 5, codigo: 'ENVIO_BOVEDA', descripcion: 'Envío a bóveda', naturaleza: 'E' },
    ] satisfies Parameters<typeof tieneComprobante>[1]
    expect(tieneComprobante({ idTransaccion: 9, idTipoMovimiento: 1 }, tipos)).toBe(true)
    expect(tieneComprobante({ idTransaccion: 9, codigoTipoMovimiento: 'RETIRO' }, tipos)).toBe(true)
    expect(tieneComprobante({ idTransaccion: null, codigoTipoMovimiento: 'RETIRO' }, tipos)).toBe(false)
    expect(tieneComprobante({ idTransaccion: 9, idTipoMovimiento: 5 }, tipos)).toBe(false)
  })
})
