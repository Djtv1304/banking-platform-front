import { describe, expect, it } from 'vitest'

import { SIN_CONFIRMAR_SERIE } from '@/features/parametros/api/series.api'
import type { ValorSerie } from '@/features/parametros/api/series.contract'
import { leerValores, mensajeErrorSerie, reemplazos } from '@/features/parametros/lib/series'
import { ApiError } from '@/shared/api'

const HOY = '2026-12-29'
const leer = (texto: string, unidad: 'PORCENTAJE' | 'INDICE' = 'PORCENTAJE') => leerValores(texto, unidad, HOY)
const errores = (texto: string, unidad?: 'PORCENTAJE' | 'INDICE') => leer(texto, unidad).errores

describe('lectura de los valores pegados', () => {
  it('entiende lo que sale de una hoja de cálculo, con encabezado, tabuladores y los dos formatos de fecha', () => {
    expect(leer('Fecha\tValor\r\n31/10/2026\t10,25\r\n2026-11-30;10.5\r\n\r\n1/12/2026, 11 %\r\n')).toEqual({
      valores: [
        { fecha: '2026-10-31', valor: '10.25' },
        { fecha: '2026-11-30', valor: '10.5' },
        { fecha: '2026-12-01', valor: '11' },
      ],
      errores: [],
    })
  })

  it('lee siempre día y mes en ese orden y conserva los ocho decimales', () => {
    expect(leer('05/03/2026 0,12345678').valores).toEqual([{ fecha: '2026-03-05', valor: '0.12345678' }])
    expect(errores('03/25/2026 1')).toEqual([{ linea: 1, mensaje: 'Fecha inválida.' }])
  })

  it.each([
    ['30/02/2026 1', 'Fecha inválida.'],
    ['31/12/1899 1', 'Fecha inválida.'],
    ['30/12/2026 1', 'La fecha no puede ser posterior a hoy.'],
    ['01/12/2026', 'Escribe la fecha y el valor.'],
    ['1.234,56 01/12/2026', 'Escribe la fecha y el valor.'],
    ['01/12/2026 1.234,56', 'Escribe el valor sin separador de miles y con hasta ocho decimales.'],
    ['01/12/2026 1,234,567', 'Escribe el valor sin separador de miles y con hasta ocho decimales.'],
    ['01/12/2026 0,123456789', 'Escribe el valor sin separador de miles y con hasta ocho decimales.'],
    ['01/12/2026 12345678901', 'Escribe el valor sin separador de miles y con hasta ocho decimales.'],
  ])('rechaza «%s» y dice por qué', (linea, mensaje) => {
    expect(leer(linea)).toEqual({ valores: [], errores: [{ linea: 1, mensaje }] })
  })

  it('señala la línea exacta de cada problema, también una fecha escrita dos veces', () => {
    expect(errores('01/12/2026 1\n\n2026-12-01 2\nhola')).toEqual([
      { linea: 3, mensaje: 'La fecha está repetida.' },
      { linea: 4, mensaje: 'Escribe la fecha y el valor.' },
    ])
  })

  it('una fecha seguida solo de separadores no trae valor, y un relleno largo de espacios no frena la lectura', () => {
    expect(errores('31/10/2026 ;;')).toEqual([{ linea: 1, mensaje: 'Escribe la fecha y el valor.' }])
    const inicio = performance.now()
    expect(errores(`31/10/2026 1${' '.repeat(50_000)}x`)).toHaveLength(1)
    expect(performance.now() - inicio).toBeLessThan(500)
  })

  it('un índice es positivo y no lleva signo de porcentaje; una tasa puede ser cero o negativa', () => {
    expect(errores('01/12/2026 0', 'INDICE')).toEqual([{ linea: 1, mensaje: 'El índice debe ser mayor que cero.' }])
    expect(errores('01/12/2026 5%', 'INDICE')).toHaveLength(1)
    expect(leer('01/12/2026 0\n02/12/2026 -0,5').valores.map((v) => v.valor)).toEqual(['0', '-0.5'])
  })

  it('exige algún valor y admite hasta 400', () => {
    expect(errores('Fecha Valor')).toEqual([{ mensaje: 'Escribe al menos un valor.' }])
    const dias = (n: number) => Array.from({ length: n }, (_, i) => `${new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10)} 1`).join('\n')
    expect(errores(dias(400))).toEqual([])
    expect(errores(dias(401))).toEqual([{ mensaje: 'Carga hasta 400 valores por vez.' }])
  })
})

describe('valores que se reemplazan', () => {
  it('compara sólo contra el vigente y omite los iguales y los nuevos', () => {
    const v = (fecha: string, valor: number, vigente = true): ValorSerie => ({ fecha, valor, vigente, revision: 1, responsable: 'QA', fechaCreacion: '2026-12-01T10:00:00Z' })
    const nuevos = [{ fecha: '2026-10-31', valor: '10.50' }, { fecha: '2026-11-30', valor: '11' }, { fecha: '2026-12-01', valor: '12' }]
    expect(reemplazos(nuevos, [v('2026-10-31', 10.5), v('2026-11-30', 9), v('2026-11-30', 8, false)])).toEqual([{ fecha: '2026-11-30', antes: 9, despues: 11 }])
  })
})

describe('mensajes de error', () => {
  const texto = (error: ApiError, accion: 'consultar' | 'crear' | 'cargar') => mensajeErrorSerie(error, accion, (s) => s)

  it('distingue la serie que no existe del servidor que aún no tiene las series', () => {
    expect(texto(new ApiError('x', 404, 'SERIE_NO_ENCONTRADA'), 'cargar')).toBe('La serie no existe.')
    expect(texto(new ApiError('x', 404, 'http_404'), 'consultar')).toBe('Las series de índices todavía no están habilitadas.')
    expect(texto(new ApiError('x', 503, 'SERIES_NO_DISPONIBLES'), 'crear')).toBe('Las series de índices todavía no están habilitadas.')
  })

  it('no afirma que falló cuando no se sabe si quedó guardado', () => {
    expect(texto(new ApiError('x', null, 'red'), 'cargar')).toContain('Puedes repetirla')
    expect(texto(new ApiError('x', 500, 'interno'), 'crear')).toContain('Revisa la lista antes de repetir')
    expect(texto(new ApiError('x', 200, SIN_CONFIRMAR_SERIE), 'cargar')).toContain('No pudimos confirmar la carga')
  })

  it('separa no poder consultar de no estar en la Matriz', () => {
    expect(texto(new ApiError('x', 403, 'SIN_PERMISO'), 'consultar')).toContain('Tu rol')
    expect(texto(new ApiError('x', 403, 'ACCESO_EXCLUSIVO_MATRIZ'), 'cargar')).toContain('agencia Matriz')
    expect(texto(new ApiError('x', 403, 'SIN_PERMISO'), 'crear')).toContain('administrador de plataforma')
  })

  it('muestra el mensaje del servidor cuando el código lo usa otra cooperativa', () => {
    expect(texto(new ApiError('Cooperativa QA: ya lo usa', 409, 'OTRA_COOPERATIVA_LO_IMPIDE'), 'crear')).toBe('Cooperativa QA: ya lo usa')
  })
})
