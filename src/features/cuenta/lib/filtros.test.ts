import { expect, it } from 'vitest'

import { armarParametros, FILTROS_VACIOS } from '@/features/cuenta/lib/filtros'

it('el número anterior solo viaja cuando se escribe', () => {
  expect(armarParametros(FILTROS_VACIOS, undefined, 1)).not.toHaveProperty('numeroAnterior')
  expect(armarParametros({ ...FILTROS_VACIOS, numeroAnterior: ' AH-001 ' }, undefined, 1).numeroAnterior).toBe('AH-001')
})
