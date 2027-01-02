import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { mensajeErrorReverso } from '@/features/caja/api/caja.api'
import { consultarVistaPreviaReverso, type VistaPreviaReverso as Vista } from '@/features/caja/api/reverso-vista.contract'
import { VistaPreviaReverso } from '@/features/caja/components/VistaPreviaReverso'
import { ApiError, apiClient } from '@/shared/api'

const vista: Vista = {
  fechaOperacion: '2026-12-27',
  fechaContable: '2027-01-01',
  fechaValor: '2026-12-27',
  cuentas: [{ idCuenta: 5, numeroCuenta: '001-5', saldoActual: 300, saldoResultante: 200, ajusteInteres: -0.05 }],
  asientos: [
    { origen: 'Reverso', lineas: [
      { codigoCuenta: '11010510', nombreCuenta: 'Caja', tipoMovimiento: 'CREDITO', monto: 100 },
      { codigoCuenta: '21013505', nombreCuenta: 'Ahorros', tipoMovimiento: 'DEBITO', monto: 100 },
    ] },
    { origen: 'AjusteInteres', lineas: [
      { codigoCuenta: '25010505', nombreCuenta: 'Intereses por pagar', tipoMovimiento: 'DEBITO', monto: 0.05 },
      { codigoCuenta: '41010505', nombreCuenta: 'Gasto de intereses', tipoMovimiento: 'CREDITO', monto: 0.05 },
    ] },
  ],
}

describe('vista previa del reverso (PAR-I05)', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('muestra el saldo, el ajuste de interés y cada línea en su lado', () => {
    const html = renderToStaticMarkup(<VistaPreviaReverso vista={vista} />).replace(/&nbsp;|\s/g, '')
    expect(html).toContain('$300,00')
    expect(html).toContain('$200,00')
    expect(html).toContain('$-0,05')
    const celdas = [...html.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, celda]) => celda)
    expect(celdas.slice(0, 3)).toEqual(['11010510·Caja', '', '$100,00'])
    expect(celdas.slice(6, 9)).toEqual(['25010505·Interesesporpagar', '$0,05', ''])
  })

  it('pide la fecha elegida y rechaza una respuesta que no entiende', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: vista, status: 200 })
    await expect(consultarVistaPreviaReverso(9, '2026-12-27')).resolves.toEqual(vista)
    expect(get).toHaveBeenCalledWith('/api/v1/transacciones/9/reverso/vista-previa', { params: { fechaValor: '2026-12-27' }, signal: undefined })
    get.mockResolvedValueOnce({ data: { cuentas: [] }, status: 200 })
    await expect(consultarVistaPreviaReverso(9, undefined)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('explica por qué no se puede usar la fecha', () => {
    expect(mensajeErrorReverso(new ApiError('x', 409, 'PERIODO_CONTABLE_NO_ABIERTO'))).toBe('El mes de esa fecha valor está cerrado. Elige una fecha de un mes abierto.')
    expect(mensajeErrorReverso(new ApiError('x', 409, 'INTERES_YA_PAGADO'), 'en')).toBe('Interest for those days has already been paid to the account. Choose a date after the last payment.')
  })
})
