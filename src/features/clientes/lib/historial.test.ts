import { describe, expect, it } from 'vitest'

import { formatearFechaHistorial } from '@/features/clientes/lib/historial'

describe('fecha visible del historial', () => {
  it.each(['', 'Z', '-05:00'])('localiza el día sin desplazar la hora ni perder precisión (%s)', (zona) => {
    const fecha = '2026-12-15T23:59:03.123456' + zona
    const espanol = formatearFechaHistorial(fecha, 'es')
    const ingles = formatearFechaHistorial(fecha, 'en')
    expect(espanol).toMatch(/^15 dic\.? 2026 /)
    expect(ingles).toMatch(/^Dec 15, 2026 /)
    expect(espanol.endsWith('23:59:03.123456' + zona)).toBe(true)
    expect(ingles.endsWith('23:59:03.123456' + zona)).toBe(true)
  })

  it('conserva la presentación anterior cuando el día es inválido', () => {
    expect(formatearFechaHistorial('2026-02-30T01:02:03', 'en')).toBe('2026-02-30 01:02:03')
  })
})
