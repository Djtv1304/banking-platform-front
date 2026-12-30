import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { errorMontoAporte, esDeCertificados, impedimentoAporte, limitesAporte } from '@/features/caja/lib/certificados'
import { depositoInicial, formularioDepositoSchema } from '@/features/caja/lib/deposito'

const primerAporte = { estado: 'PendienteDeposito' as const, minimoPrimerAporte: 20, montoAdicionalPermitido: 80.1, redencionPorPagar: null }
const activa = { ...primerAporte, estado: 'ACTIVA' as const }

describe('límites del aporte a certificados', () => {
  it('reconoce solo las cuentas de certificados', () => {
    expect(esDeCertificados({ tipoCuenta: 'CERTIFICADO_APORTACION' })).toBe(true)
    expect(esDeCertificados({ codigoTipoProducto: 'CERTIFICADO_APORTACION', tipoCuenta: 'Ahorro' })).toBe(true)
    expect(esDeCertificados({ codigoTipoProducto: 'CUENTA_AHORRO', tipoCuenta: 'CERTIFICADO_APORTACION' })).toBe(false)
    expect(esDeCertificados({ tipoCuenta: 'AHORRO' } as never)).toBe(false)
  })

  it('pide el mínimo solo en el primer aporte', () => {
    expect(limitesAporte(primerAporte)).toEqual({ minimo: 20, maximo: 80.1 })
    expect(limitesAporte(activa)).toEqual({ minimo: null, maximo: 80.1 })
  })

  it('acepta los bordes exactos y rechaza un centavo fuera', () => {
    const limites = limitesAporte(primerAporte)
    expect(errorMontoAporte(8010, limites)).toBeNull()
    expect(errorMontoAporte(2000, limites)).toBeNull()
    expect(errorMontoAporte(8011, limites)).toMatch(/supera el tope/)
    expect(errorMontoAporte(1999, limites)).toMatch(/al menos/)
  })

  it('explica por qué no se puede aportar', () => {
    expect(impedimentoAporte(activa)).toBeNull()
    expect(impedimentoAporte({ ...activa, montoAdicionalPermitido: 0, redencionPorPagar: { idRedencion: 1, montoAutorizado: 50 } })).toMatch(/redención por pagar/)
    expect(impedimentoAporte({ ...activa, montoAdicionalPermitido: null })).toMatch(/capital social/)
    expect(impedimentoAporte({ ...activa, montoAdicionalPermitido: 0 })).toBe('El cliente ya alcanzó su tope de aportes.')
    expect(impedimentoAporte({ ...primerAporte, montoAdicionalPermitido: 10 })).toMatch(/primer aporte exige/)
  })
})

describe('formulario del aporte', () => {
  const valores = new Map([[1, 20], [2, 50]])
  const cuenta = { idCuenta: 5, idCliente: 9 }
  const campos = { ...depositoInicial(cuenta), monto: '100', cantidades: { d2: '2' } }
  const titular = [{ idCliente: 9, nombre: 'Titular QA' }]

  it('aplica el tope solo al aporte', () => {
    const aporte = formularioDepositoSchema(cuenta, titular, valores, limitesAporte(activa)).safeParse(campos)
    expect(aporte.error?.issues).toEqual([expect.objectContaining({ path: ['monto'], message: expect.stringMatching(/supera el tope/) })])
    expect(formularioDepositoSchema(cuenta, titular, valores).safeParse(campos).success).toBe(true)
  })

  it('arma el mismo cuerpo del depósito', () => {
    const datos = formularioDepositoSchema(cuenta, titular, valores, limitesAporte(primerAporte)).parse({ ...campos, monto: '20', cantidades: { d1: '1' } })
    expect(datos).toEqual({ idCuenta: 5, monto: 20, desglose: [{ idDenominacion: 1, cantidad: 1 }], depositante: { rol: 'Titular', idCliente: 9 } })
  })
})
