import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import {
  armarParametrosMayor,
  diasDelRango,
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
