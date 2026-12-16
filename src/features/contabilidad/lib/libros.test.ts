import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import {
  agenciaDeLibro,
  armarParametrosBalance,
  armarParametrosMayor,
  descuadresBalance,
  enlaceMayor,
  etiquetaNivel,
  rangoDeUrl,
  sangriaNivel,
  diasDelRango,
  mensajeErrorExportacion,
  mensajeErrorLibros,
  rangoMesActual,
  resumenPaginacionMayor,
  validarRango,
} from '@/features/contabilidad/lib/libros'

describe('rango de fechas de los libros', () => {
  it('cuenta los dos extremos como el backend', () => {
    expect(diasDelRango('2026-12-01', '2026-12-01')).toBe(1)
    expect(diasDelRango('2026-09-01', '2026-12-02')).toBe(93)
    expect(diasDelRango('2026-02-30', '2026-03-01')).toBeNull()
  })

  it('acepta hasta el máximo y rechaza un día más', () => {
    expect(validarRango('2026-09-01', '2026-12-02', 93)).toEqual({})
    expect(validarRango('2026-08-31', '2026-12-02', 93).fechaHasta).toMatch(/93 días; este tiene 94/)
  })

  it('pide las dos fechas y que la final no sea anterior', () => {
    expect(validarRango('', '', 93)).toEqual({ fechaDesde: 'Indica la fecha inicial.', fechaHasta: 'Indica la fecha final.' })
    expect(validarRango('2026-12-02', '2026-12-01', 93).fechaHasta).toMatch(/anterior/)
    expect(validarRango('2026-13-01', '2026-12-01', 93).fechaDesde).toMatch(/válida/)
  })

  it('propone del primero del mes a hoy', () => {
    expect(rangoMesActual(new Date(2026, 11, 2))).toEqual({ fechaDesde: '2026-12-01', fechaHasta: '2026-12-02' })
  })
})

describe('libro mayor', () => {
  it('manda la agencia solo si se eligió una', () => {
    const base = { fechaDesde: '2026-12-01', fechaHasta: '2026-12-02' }
    expect(armarParametrosMayor({ ...base, idAgencia: '' }, 2, 50)).toEqual({ ...base, page: '2', pageSize: '50' })
    expect(armarParametrosMayor({ ...base, idAgencia: '001' }, 1, 50).idAgencia).toBe('001')
  })

  it('resume la paginación en movimientos', () => {
    expect(resumenPaginacionMayor(2, 120, 50)).toBe('Página 2 de 3 · 120 movimientos')
    expect(resumenPaginacionMayor(1, 1, 50)).toBe('Página 1 de 1 · 1 movimiento')
  })

  it('traduce los errores del backend', () => {
    expect(mensajeErrorLibros(new ApiError('x', 400, 'RANGO_EXCEDIDO'))).toMatch(/demasiado largo/)
    expect(mensajeErrorLibros(new ApiError('x', 404, 'CUENTA_NO_ENCONTRADA'))).toMatch(/ya no existe/)
    expect(mensajeErrorLibros(new ApiError('x', 403, 'SIN_PERMISO'))).toMatch(/Tu rol/)
    expect(mensajeErrorLibros(new ApiError('x', 403, 'ACCESO_EXCLUSIVO_MATRIZ'))).toMatch(/matriz/)
  })
})

describe('balance de comprobación', () => {
  it('manda el nivel y la agencia solo si se eligió una', () => {
    const base = { fechaDesde: '2026-01-01', fechaHasta: '2026-12-02', nivel: 4 }
    expect(armarParametrosBalance({ ...base, idAgencia: '' })).toEqual({ fechaDesde: '2026-01-01', fechaHasta: '2026-12-02', nivel: '4' })
    expect(armarParametrosBalance({ ...base, idAgencia: '002' }).idAgencia).toBe('002')
  })

  it('nombra y sangra cada nivel', () => {
    expect(etiquetaNivel(1)).toBe('Elemento (1 dígito)')
    expect(etiquetaNivel(6)).toBe('Subcuenta (6 dígitos)')
    expect([1, 2, 4, 6].map(sangriaNivel)).toEqual([0, 1, 2, 3])
  })

  it('el enlace al mayor lleva el rango solo si cabe en 93 días', () => {
    expect(enlaceMayor('1101', { fechaDesde: '2026-12-01', fechaHasta: '2026-12-02' }, 93)).toBe('/contabilidad/mayor?cuenta=1101&desde=2026-12-01&hasta=2026-12-02')
    expect(enlaceMayor('1101', { fechaDesde: '2026-01-01', fechaHasta: '2026-12-02' }, 93)).toBe('/contabilidad/mayor?cuenta=1101')
  })

  it('el mayor solo acepta por la URL un rango válido', () => {
    expect(rangoDeUrl('2026-12-01', '2026-12-02', 93)).toEqual({ fechaDesde: '2026-12-01', fechaHasta: '2026-12-02' })
    expect(rangoDeUrl('2026-12-02', '2026-12-01', 93)).toBeUndefined()
    expect(rangoDeUrl(null, '2026-12-01', 93)).toBeUndefined()
  })

  it('calcula qué no cuadra', () => {
    expect(descuadresBalance({ debitos: 100, creditos: 90.5, activo: 50, pasivo: 20, patrimonio: 10, resultado: 15 })).toEqual({ sumas: 9.5, ecuacion: 5 })
  })

  it('el alcance parcial fija la agencia; el global permite todas', () => {
    expect(agenciaDeLibro('002', { bloquearAgencia: true, agenciaFija: '001' })).toBe('001')
    expect(agenciaDeLibro('', { permitirTodas: true })).toBe('')
    expect(agenciaDeLibro('', { permitirTodas: false, agenciaInicial: '001' })).toBe('001')
  })
})

describe('mensajeErrorExportacion (#455)', () => {
  it('explica el tope de filas según el formato y el permiso que falta', () => {
    expect(mensajeErrorExportacion(new ApiError('x', 422, 'REP_FILAS_MAX_CSV'))).toMatch(/demasiadas filas para un CSV/)
    expect(mensajeErrorExportacion(new ApiError('x', 422, 'REP_FILAS_MAX_PDF'))).toMatch(/exporta a CSV/)
    expect(mensajeErrorExportacion(new ApiError('x', 403, 'SIN_PERMISO'))).toMatch(/org-exportar/)
  })

  it('lo demás se dice igual que en la consulta', () => {
    expect(mensajeErrorExportacion(new ApiError('x', 400, 'RANGO_EXCEDIDO'))).toMatch(/demasiado largo/)
    expect(mensajeErrorExportacion(new ApiError('x', 403, 'ACCESO_EXCLUSIVO_MATRIZ'))).toMatch(/matriz/)
  })
})
