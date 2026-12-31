import { expect, it } from 'vitest'

import { diaSiguiente } from '@/features/credito/fechas'

it('la versión siguiente empieza el día después de la última, también al cambiar de mes o de año', () => {
  expect(diaSiguiente('2027-01-15')).toBe('2027-01-16')
  expect(diaSiguiente('2028-02-28')).toBe('2028-02-29')
  expect(diaSiguiente('2026-12-31')).toBe('2027-01-01')
})
