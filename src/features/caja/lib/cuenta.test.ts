import { describe, expect, it } from 'vitest'

import { elegirCuenta } from '@/features/caja/lib/cuenta'

describe('cuenta que muestra la ventanilla', () => {
  const resumen = { numero: '1' }
  const detalle = { numero: '1', nombreTitular: 'Titular QA' }

  it('de otra agencia muestra el detalle con el titular, y el resumen solo si el detalle falla', () => {
    expect(elegirCuenta(false, { data: detalle, errorUpdateCount: 0 }, resumen)).toBe(detalle)
    expect(elegirCuenta(false, { errorUpdateCount: 0 }, resumen)).toBeUndefined()
    expect(elegirCuenta(false, { errorUpdateCount: 1 }, resumen)).toBe(resumen)
  })

  it('de la agencia propia exige el detalle', () => {
    expect(elegirCuenta(true, { errorUpdateCount: 1 }, resumen)).toBeUndefined()
  })
})
