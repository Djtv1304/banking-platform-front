import { describe, expect, it } from 'vitest'

import { esMismoMes, formatearMes, mesDeFecha, sumarMeses } from '@/features/contabilidad/lib/mes-contable'

describe('mes contable', () => {
  it('saca el mes de una fecha y cruza de año en los dos sentidos', () => {
    expect(mesDeFecha('2026-12-14')).toEqual({ anio: 2026, mes: 12 })
    expect(sumarMeses({ anio: 2027, mes: 1 }, -1)).toEqual({ anio: 2026, mes: 12 })
    expect(sumarMeses({ anio: 2026, mes: 12 }, 1)).toEqual({ anio: 2027, mes: 1 })
    expect(sumarMeses({ anio: 2026, mes: 3 }, -15)).toEqual({ anio: 2024, mes: 12 })
  })

  it('compara y nombra el mes', () => {
    expect(esMismoMes({ anio: 2026, mes: 11 }, { anio: 2026, mes: 11 })).toBe(true)
    expect(esMismoMes({ anio: 2025, mes: 11 }, { anio: 2026, mes: 11 })).toBe(false)
    expect(formatearMes({ anio: 2026, mes: 1 })).toBe('enero de 2026')
  })
})
