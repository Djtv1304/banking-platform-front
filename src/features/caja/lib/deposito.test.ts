import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { MAXIMO_SERIES } from '@/features/caja/api/deposito.contract'
import { leerSeries, revisarSeries, seriesPorRegistrar } from '@/features/caja/lib/deposito'

describe('leerSeries (CAJ-10)', () => {
  it('devuelve las series en mayúsculas, separadas por espacios o saltos de línea', () => {
    expect(leerSeries('  ab12cd \n Ef34\tgh56 ', 3)).toEqual(['AB12CD', 'EF34', 'GH56'])
  })

  it('detecta repetidas sin distinguir mayúsculas', () => {
    expect(leerSeries('ab12 AB12', 2)).toBeNull()
    expect(leerSeries('Ab12 aB12 CD34', 3)).toBeNull()
  })

  it('exige exactamente una serie por billete', () => {
    expect(leerSeries('', 1)).toBeNull()
    expect(leerSeries('AB12', 2)).toBeNull()
    expect(leerSeries('AB12 CD34 EF56', 2)).toBeNull()
  })

  it('acepta de 1 a 20 letras o números, sin otros caracteres', () => {
    expect(leerSeries('A', 1)).toEqual(['A'])
    expect(leerSeries('A'.repeat(20), 1)).toEqual(['A'.repeat(20)])
    expect(leerSeries('A'.repeat(21), 1)).toBeNull()
    expect(leerSeries('AB-12', 1)).toBeNull()
    expect(leerSeries('ÑA12', 1)).toBeNull()
  })
})

describe('revisarSeries (CAJ-10)', () => {
  const desglose = [
    { idDenominacion: 12, cantidad: 2 },
    { idDenominacion: 9, cantidad: 3 },
    { idDenominacion: 4, cantidad: 1 },
  ]

  it('sin política no pide series ni arma piezas', () => {
    for (const politica of [undefined, null, []]) {
      const revision = revisarSeries(desglose, politica, {})
      expect(revision).toEqual({ requeridas: [], piezas: [], completas: true, repetidas: false })
    }
  })

  it('pide solo las denominaciones que indica el backend, sean cuales sean', () => {
    // Piloto de $100 (aquí, la 12) y otra política con dos denominaciones: ninguna está fijada en el front
    expect(revisarSeries(desglose, [12], {}).requeridas.map(({ pieza }) => pieza.idDenominacion)).toEqual([12])
    expect(revisarSeries(desglose, [9, 4], {}).requeridas.map(({ pieza }) => pieza.idDenominacion)).toEqual([9, 4])
    // Una denominación exigida que no está en el desglose no pide nada
    expect(revisarSeries(desglose, [99], {}).requeridas).toEqual([])
  })

  it('arma una pieza por denominación con la cantidad del desglose y las series en mayúsculas', () => {
    const revision = revisarSeries(desglose, [12, 4], { 12: 'ab01 ab02', 4: 'cd01' })
    expect(revision.completas).toBe(true)
    expect(revision.repetidas).toBe(false)
    expect(revision.piezas).toEqual([
      { idDenominacion: 12, cantidadDeclarada: 2, series: ['AB01', 'AB02'] },
      { idDenominacion: 4, cantidadDeclarada: 1, series: ['CD01'] },
    ])
  })

  it('no está completa mientras falte o sobre alguna serie', () => {
    expect(revisarSeries(desglose, [12, 4], { 12: 'AB01 AB02' }).completas).toBe(false)
    expect(revisarSeries(desglose, [12], { 12: 'AB01' }).completas).toBe(false)
    expect(revisarSeries(desglose, [12], { 12: 'AB01 AB02 AB03' }).completas).toBe(false)
    expect(revisarSeries(desglose, [12], { 12: 'AB01 ab01' }).completas).toBe(false)
  })

  it('detecta la misma serie en dos denominaciones sin distinguir mayúsculas', () => {
    const revision = revisarSeries(desglose, [12, 4], { 12: 'AB01 AB02', 4: 'ab02' })
    expect(revision.completas).toBe(true)
    expect(revision.repetidas).toBe(true)
  })

  it('sobre el tope del backend no arma la pieza', () => {
    const revision = revisarSeries([{ idDenominacion: 12, cantidad: MAXIMO_SERIES + 1 }], [12], { 12: 'AB01' })
    expect(revision.piezas).toEqual([])
    expect(revision.completas).toBe(false)
  })
})

describe('seriesPorRegistrar: registro posterior solo para comprobantes históricos', () => {
  const desglose = [{ idDenominacion: 12, cantidad: 2 }, { idDenominacion: 2, cantidad: 1 }]
  const piezas = [{ idDenominacion: 12, cantidadDeclarada: 2, series: ['AB01', 'AB02'] }]

  it('con seriesPendientes vacía no deja nada pendiente, aunque lo exigido y lo enviado no se comparen', () => {
    expect(seriesPorRegistrar({ denominacionesConSerie: [12], seriesPendientes: [] }, { desglose, piezas })).toEqual([])
    // Una repetición (200) devuelve el comprobante original: tampoco ofrece el registro posterior
    expect(seriesPorRegistrar({ denominacionesConSerie: [12, 2], seriesPendientes: [] }, { desglose })).toEqual([])
  })

  it('con seriesPendientes, ofrece solo esas denominaciones del desglose', () => {
    expect(seriesPorRegistrar({ denominacionesConSerie: [12, 2], seriesPendientes: [2] }, { desglose, piezas }))
      .toEqual([{ idDenominacion: 2, cantidad: 1 }])
  })

  it('sin política, o sin denominaciones con serie, no pide nada', () => {
    expect(seriesPorRegistrar({}, { desglose })).toEqual([])
    expect(seriesPorRegistrar({ denominacionesConSerie: null }, { desglose })).toEqual([])
    expect(seriesPorRegistrar({ denominacionesConSerie: [] }, { desglose })).toEqual([])
  })

  it('un comprobante anterior (sin seriesPendientes) conserva el registro posterior de lo que el envío no llevó', () => {
    expect(seriesPorRegistrar({ denominacionesConSerie: [12] }, { desglose })).toEqual([{ idDenominacion: 12, cantidad: 2 }])
    expect(seriesPorRegistrar({ denominacionesConSerie: [12, 2] }, { desglose, piezas })).toEqual([{ idDenominacion: 2, cantidad: 1 }])
    expect(seriesPorRegistrar({ denominacionesConSerie: [12], seriesPendientes: null }, { desglose, piezas })).toEqual([])
  })
})
