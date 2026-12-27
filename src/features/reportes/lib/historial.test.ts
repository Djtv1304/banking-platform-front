import { describe, expect, it, vi } from 'vitest'

import { formatearFechaIso } from '@/features/reportes/lib/fechas'
import { describirFiltros, etiquetaFormato, rangoInvalido, tonoResultado } from '@/features/reportes/lib/historial'

vi.mock('@/shared/theme', () => ({ useThemeStore: () => ({}) }))

const reporte = { filtros: [{ nombre: 'desde', etiqueta: 'Fecha inicial', tipo: 'fecha' as const, obligatorio: true, opciones: [] }] }

describe('historial de reportes', () => {
  it('nombra los filtros con la etiqueta del reporte y omite los vacíos', () => {
    expect(describirFiltros('{"desde":"2026-12-01","cedula":"******3456","agencia":null,"estado":""}', reporte)).toBe('Fecha inicial: 01/12/2026 · cedula: ******3456')
  })

  it.each([['{}', '—'], ['', '—'], ['{"desde":"2026-1', '{"desde":"2026-1'], ['[1]', '[1]']])('filtros %j → %j', (entrada, salida) => {
    expect(describirFiltros(entrada)).toBe(salida)
  })

  it('una hora sin zona está en UTC y se muestra en la de Ecuador', () => {
    expect(formatearFechaIso('2026-12-11T01:30:00')).toBe(formatearFechaIso('2026-12-10T20:30:00-05:00'))
    expect(formatearFechaIso('2026-12-11T01:30:00')).toContain('10')
    expect(formatearFechaIso('Todos')).toBeNull()
  })

  it('formato, resultado y rango', () => {
    expect(etiquetaFormato('Vista')).toBe('Vista previa')
    expect(etiquetaFormato('CSV')).toBe('CSV')
    expect(['Exitoso', 'Rechazado', 'Fallido', 'Nuevo'].map(tonoResultado)).toEqual(['exito', 'advertencia', 'peligro', 'neutro'])
    expect(rangoInvalido('2026-12-10', '2026-12-09')).toBe(true)
    expect(rangoInvalido('2026-12-10', '2026-12-10')).toBe(false)
    expect(rangoInvalido('2026-12-10', '')).toBe(false)
  })
})
