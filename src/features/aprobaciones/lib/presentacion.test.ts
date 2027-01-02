import { describe, expect, it } from 'vitest'

import { desgloseReverso, esLimiteOperacion, esPagoJudicial, esReversoTransaccion, objetivoLimiteOperacion, objetivoPagoJudicial, presentacionLimiteEfectivo, presentacionLimiteOperacion, presentacionPagoJudicial, presentacionReverso, reversoSinDetalle } from '@/features/aprobaciones/lib/presentacion'

const limite = (valor: string) => presentacionLimiteEfectivo.valor('limiteEfectivoCaja', valor)
// Intl separa el símbolo con un espacio duro o normal según el motor: se compara sin él
const sinEspacios = (texto: string | undefined) => texto?.replace(/\s/g, '')

describe('presentación del cambio de límite de efectivo', () => {
  it('muestra el límite en dólares con el formato de la cooperativa', () => {
    expect(sinEspacios(limite('8000'))).toBe('$8.000,00')
    expect(sinEspacios(limite('8000.00'))).toBe('$8.000,00')
    expect(sinEspacios(limite('1234.5'))).toBe('$1.234,50')
    expect(sinEspacios(limite('999999999999.99'))).toBe('$999.999.999.999,99')
  })

  it('redondea como Intl sobre el número recibido, sin pasar por centavos', () => {
    expect(sinEspacios(limite('1.005'))).toBe('$1,01')
    expect(sinEspacios(limite('1.0049'))).toBe('$1,00')
    expect(sinEspacios(limite('2.675'))).toBe('$2,68')
  })

  it('equivale al formateador de Caja que reemplaza en formato y redondeo', () => {
    // Definición de formatearMonto en caja/lib/formato.ts; se copia para no importar internos de otro módulo
    const caja = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
    const casos = new Set([
      '0', '0.004', '0.005', '0.015', '0.125', '1.005', '1.015', '2.675', '1234.565', '1.0049999999999999999',
      '999999999999.995', '12345678901234567890', '9007199254740993', '0.0000001', '100000000000000000000000',
    ])
    let semilla = 42
    const siguiente = () => {
      semilla = (semilla * 1103515245 + 12345) % 2147483648
      return semilla
    }
    while (casos.size < 3000) {
      const decimales = String(siguiente()).padStart(10, '0').slice(0, siguiente() % 6)
      const entero = String(siguiente() % 10 ** (1 + (siguiente() % 12)))
      casos.add(decimales ? `${entero}.${decimales}` : entero)
    }
    const distintos = [...casos].filter((valor) => limite(valor) !== caja.format(Number(valor)))
    expect(distintos).toEqual([])
  })

  it('deja los demás campos y los valores que no son importes a la presentación común', () => {
    expect(limite('-5')).toBeUndefined()
    expect(limite('1e3')).toBeUndefined()
    expect(limite('abc')).toBeUndefined()
    expect(presentacionLimiteEfectivo.valor('estado', '8000')).toBeUndefined()
  })
})

describe('aprobación PAR-EDITAR sobre LimiteOperacion', () => {
  it('nombra el alcance y muestra los montos en dólares', () => {
    expect(esLimiteOperacion({ codigoTransaccion: 'PAR-EDITAR', tipoObjetivo: 'LimiteOperacion' })).toBe(true)
    expect(esLimiteOperacion({ codigoTransaccion: 'PAR-EDITAR', tipoObjetivo: 'CajaFisica' })).toBe(false)
    expect(objetivoLimiteOperacion({ codigoTipoTransaccion: 'Retiro', idCanal: 1, idAgencia: '001' }, false)).toBe('Cambio de límite operativo · Retiro · canal 1 · agencia 001')
    expect(objetivoLimiteOperacion({ codigoTipoTransaccion: 'Transferencia_Enviada', idCanal: 2, idAgencia: null }, true)).toBe('Nuevo límite operativo · Transferencia Enviada · canal 2 · global')
    expect(presentacionLimiteOperacion.campo('montoMaximoDiario')).toBe('Máximo diario')
    expect(presentacionLimiteOperacion.valor('montoMaximoDiario', '500.00')?.replace(/\s/g, '')).toBe('$500,00')
    expect(presentacionLimiteOperacion.valor('vigenciaDesde', '2027-01-01')).toBeUndefined()
  })
})

describe('reverso de transacción (E7-08)', () => {
  it('reconoce la solicitud TRX-REVERSAR y nombra lo que congela', () => {
    expect(esReversoTransaccion({ codigoTransaccion: 'TRX-REVERSAR', tipoObjetivo: 'Transaccion' })).toBe(true)
    expect(esReversoTransaccion({ codigoTransaccion: 'PAR-EDITAR', tipoObjetivo: 'Transaccion' })).toBe(false)
    expect(presentacionReverso.campo('estado')).toBe('Estado de la transacción')
    expect(presentacionReverso.campo('jornadaSolicitante')).toBe('Jornada de caja de quien lo solicita')
  })

  it('muestra al aprobador el motivo, la operación original y el monto en dólares', () => {
    expect(presentacionReverso.campo('motivo')).toBe('Motivo del reverso')
    expect(presentacionReverso.valor('tipoTransaccion', 'Deposito')).toBe('Depósito')
    expect(presentacionReverso.valor('monto', '60.00')?.replace(/\s/g, '')).toBe('$60,00')
    expect(presentacionReverso.valor('motivo', 'Error de digitación')).toBeUndefined()
    expect(presentacionReverso.campo('fechaValor')).toBe('Fecha valor')
    expect(presentacionReverso.valor('fechaValor', '2026-12-28')).toBe('28 de diciembre de 2026')
    expect(presentacionReverso.valor('fechaValor', '—')).toBeUndefined()
    expect(presentacionReverso.campo('ajusteInteres')).toBe('Ajuste de interés')
    expect(presentacionReverso.valor('ajusteInteres', '-0.05')?.replace(/\s/g, '')).toBe('$-0,05')
  })

  it('separa el desglose para su tabla y suma en centavos', () => {
    const despues = { estado: 'Reversada', motivo: 'Error', monto: '60.30', desglose: [
      { idDenominacion: 2, valor: '20.00', cantidad: 3 },
      { idDenominacion: 9, valor: '0.10', cantidad: 3 },
    ] }
    const leido = desgloseReverso(despues)
    expect(leido?.resto).toEqual({ estado: 'Reversada', motivo: 'Error', monto: '60.30' })
    expect(leido?.filas.map((f) => [f.denominacion, f.piezas, f.subtotal].map((t) => t.replace(/\s/g, '')))).toEqual([
      ['$20,00', '3', '$60,00'], ['$0,10', '3', '$0,30'],
    ])
    expect(leido?.total.replace(/\s/g, '')).toBe('$60,30')
  })

  it('tolera la transferencia sin desglose y las solicitudes anteriores al detalle', () => {
    expect(desgloseReverso({ estado: 'Reversada', motivo: 'Error', desglose: null })).toBeNull()
    // Un desglose que no se puede leer queda en el comparador tal como llegó
    expect(desgloseReverso({ desglose: [{ idDenominacion: 2 }] })).toBeNull()
    expect(reversoSinDetalle({ estado: 'Reversada', jornadaSolicitante: 4 })).toBe(true)
    expect(reversoSinDetalle({ estado: 'Reversada', motivo: 'Error' })).toBe(false)
  })
})

describe('presentación del pago judicial (E7-16)', () => {
  it('reconoce RET-EJECUTAR sobre una retención y nombra cuenta y retención', () => {
    expect(esPagoJudicial({ codigoTransaccion: 'RET-EJECUTAR', tipoObjetivo: 'Retencion' })).toBe(true)
    expect(esPagoJudicial({ codigoTransaccion: 'CTA-LIBERACION', tipoObjetivo: 'Retencion' })).toBe(false)
    expect(objetivoPagoJudicial('15:7')).toBe('Pago judicial de la retención 7 de la cuenta 15')
  })

  it('muestra el monto como moneda y el estado propuesto', () => {
    expect(presentacionPagoJudicial.campo('monto')).toBe('Monto del abono')
    expect(presentacionPagoJudicial.campo('remanente')).toBe('Remanente retenido')
    expect(sinEspacios(presentacionPagoJudicial.valor('monto', '250.00'))).toBe(sinEspacios(presentacionLimiteEfectivo.valor('limiteEfectivoCaja', '250.00')))
    expect(presentacionPagoJudicial.valor('estado', 'Ejecutada')).toBe('Pagada por orden judicial')
  })
})
