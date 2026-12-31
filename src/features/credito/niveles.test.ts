import { describe, expect, it } from 'vitest'

import { filasParaEnviar } from '@/features/credito/configuracion.campos'
import { filasInalcanzables, rangoPorMonto, revisarAprobador, revisarEscalamientos, revisarNiveles, siguienteDesde, superaUltimoRango } from '@/features/credito/niveles'

const nivel = (montoDesde: string, montoHasta: string | null, nivelJerarquiaMinimo: unknown = 1, aprobacionesRequeridas: unknown = 1) =>
  ({ montoDesde, montoHasta, nivelJerarquiaMinimo, aprobacionesRequeridas })

describe('Niveles de aprobación', () => {
  it('ubica 5.000 en el nivel 1 y 8.000 en el nivel 2', () => {
    const { error, rangos = [] } = revisarNiveles([nivel('5000.01', null, 2, 2), nivel('0', '5000,00')])
    expect(error).toBeUndefined()
    expect(rangoPorMonto(rangos, 500000n)).toMatchObject({ fila: 2, nivel: 1 })
    expect(rangoPorMonto(rangos, 500001n)).toMatchObject({ fila: 1, nivel: 2 })
    expect(rangoPorMonto(rangos, 800000n)).toMatchObject({ nivel: 2, firmas: 2 })
  })

  it.each([
    [[], 'Añade al menos un rango de aprobación.', 0],
    [[nivel('0', '5000'), nivel('5000', null)], 'Fila {fila}. El rango se solapa con otro rango.', 2],
    [[nivel('0', null), nivel('10', '20')], 'Fila {fila}. El rango se solapa con otro rango.', 2],
    [[nivel('0', '5000'), nivel('5000.02', null)], 'Fila {fila}. Hay montos sin cubrir antes de este rango.', 2],
    [[nivel('1', null)], 'Fila {fila}. Hay montos sin cubrir antes de este rango.', 1],
    [[nivel('5.000,00', null)], 'Fila {fila}. Usa montos sin separador de miles y con hasta dos decimales.', 1],
    [[nivel('10', '5')], 'Fila {fila}. El monto final es menor que el inicial.', 1],
    [[nivel('0', null, 0)], 'Fila {fila}. El nivel debe estar entre 1 y 32767.', 1],
    [[nivel('0', null, 1, 256)], 'Fila {fila}. Indica entre 1 y 255 firmas.', 1],
  ])('rechaza %j', (filas, error, fila) => {
    expect(revisarNiveles(filas)).toEqual({ error, fila })
  })

  it('admite un tope en el último rango y deriva lo superior al Consejo', () => {
    const { error, rangos = [] } = revisarNiveles([nivel('0', '5000'), nivel('5000.01', '20000', 2)])
    expect(error).toBeUndefined()
    expect(superaUltimoRango(rangos, 2000000n)).toBe(false)
    expect(superaUltimoRango(rangos, 2000001n)).toBe(true)
    expect(rangoPorMonto(rangos, 2000001n)).toBeUndefined()
    expect(superaUltimoRango(revisarNiveles([nivel('0', null)]).rangos ?? [], 99999999n)).toBe(false)
  })

  it('exige una ponderación no menor que las firmas', () => {
    const con = (ponderacionRequerida: unknown) => revisarNiveles([{ ...nivel('0', null, 1, 2), ponderacionRequerida }])
    expect(con(null).rangos?.[0].ponderacion).toBeNull()
    expect(con('3').rangos?.[0].ponderacion).toBe(3)
    expect(con('1').error).toMatch(/ponderación requerida/)
    expect(con('32768').error).toMatch(/ponderación requerida/)
  })

  it('no repite criterios, salvo OFICINA con otra agencia', () => {
    const criterio = (codigo: string, idAgencia: string | null = null) =>
      ({ criterio: codigo, idAgencia, montoDesde: null, nivelJerarquiaMinimo: 2, aprobacionesRequeridas: 1 })
    expect(revisarEscalamientos([criterio('OFICINA', '001'), criterio('OFICINA', '002'), criterio('PEP')]).error).toBeUndefined()
    expect(revisarEscalamientos([criterio('OFICINA', '001'), criterio('OFICINA', '001')])).toMatchObject({ fila: 2 })
    expect(revisarEscalamientos([criterio('PEP'), criterio('PEP')]).error).toMatch(/criterio ya está/)
    expect(revisarEscalamientos([]).error).toBeUndefined()
  })

  it.each([
    [{}, undefined],
    [{ organo: 'ConsejoAdministracion' }, undefined],
    [{ organo: 'Gerencia', montoMaximo: '20000.00', sustento: 'Estatuto, art. 12' }, undefined],
    [{ montoMaximo: '20000.00', sustento: 'Asamblea' }, undefined],
    [{ organo: 'Gerencia' }, 'La Gerencia requiere monto máximo y sustento.'],
    [{ montoMaximo: '20000' }, 'Describe el sustento con al menos 3 caracteres.'],
    [{ sustento: 'Asamblea' }, 'El monto máximo debe ser mayor que cero.'],
    [{ montoMaximo: '0', sustento: 'Asamblea' }, 'El monto máximo debe ser mayor que cero.'],
    [{ montoMaximo: '10', sustento: ' ab ' }, 'Describe el sustento con al menos 3 caracteres.'],
    [{ nivelJerarquia: '' }, 'El nivel debe estar entre 1 y 32767.'],
    [{ ponderacion: 0 }, 'La ponderación de la firma debe estar entre 1 y 255.'],
    [{ idUsuario: '' }, 'Elige a la persona en la lista de resultados.'],
  ])('revisa al aprobador %j', (datos, error) => {
    expect(revisarAprobador({ idUsuario: 4, nivelJerarquia: 2, ponderacion: 1, organo: null, montoMaximo: null, sustento: null, ...datos }, [])).toBe(error)
  })

  it('no repite personas aunque una llegue como texto', () => {
    const persona = (idUsuario: unknown) => ({ idUsuario, nivelJerarquia: 2, ponderacion: 1 })
    expect(revisarAprobador(persona('4'), [persona(4)])).toBe('Esta persona ya está en la lista de aprobadores.')
    expect(revisarAprobador(persona('4'), [persona(5)])).toBeUndefined()
  })

  it('envía los tipos del contrato y vacía lo que no aplica', () => {
    expect(filasParaEnviar('aprobadores', [{ idUsuario: '4', nivelJerarquia: '2', ponderacion: '1', organo: '', montoMaximo: '', sustento: '' }]))
      .toEqual([{ idUsuario: 4, nivelJerarquia: 2, ponderacion: 1, organo: null, montoMaximo: null, sustento: null }])
    expect(filasParaEnviar('escalamientos', [{ criterio: 'PEP', idAgencia: '001', montoDesde: '10,5', nivelJerarquiaMinimo: '2', aprobacionesRequeridas: '1', ponderacionRequerida: '' }]))
      .toEqual([{ criterio: 'PEP', idAgencia: null, montoDesde: '10.5', nivelJerarquiaMinimo: 2, aprobacionesRequeridas: 1 }])
  })

  it('avisa cuando los aprobadores no reúnen firmas o ponderación', () => {
    const aprobadores = [{ nivelJerarquia: 2, ponderacion: 3 }, { nivelJerarquia: 1, ponderacion: 1 }]
    expect(filasInalcanzables([nivel('0', null, 1, 2)], aprobadores)).toEqual([])
    // Una sola persona con peso 3 no cierra dos firmas
    expect(filasInalcanzables([nivel('0', null, 2, 2)], aprobadores)).toEqual([{ fila: 1, personas: 1, suma: 3 }])
    expect(filasInalcanzables([{ ...nivel('0', null, 1, 2), ponderacionRequerida: 5 }], aprobadores)).toEqual([{ fila: 1, personas: 2, suma: 4 }])
  })

  it('propone el siguiente inicio un centavo después', () => {
    expect(siguienteDesde('5000')).toBe('5000.01')
    expect(siguienteDesde('5000,99')).toBe('5001.00')
    expect(siguienteDesde(null)).toBe('')
  })
})
