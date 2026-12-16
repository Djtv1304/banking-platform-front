import { describe, expect, it } from 'vitest'

import { errorDocumento, limpiarDocumento } from '@/features/tarjetas/lib/documento'

describe('documento del cliente', () => {
  it('normaliza el pasaporte a mayúsculas sin símbolos', () => {
    expect(limpiarDocumento('P', 'e2e-atm0001')).toBe('E2EATM0001')
  })
  it('cédula y RUC solo conservan dígitos', () => {
    expect(limpiarDocumento('C', '17a10b')).toBe('1710')
  })
  it('valida largo por tipo', () => {
    expect(errorDocumento('P', 'E2EATM0001')).toBeUndefined()
    expect(errorDocumento('P', 'AB1')).toMatch(/entre 5 y 13/)
    expect(errorDocumento('P', 'A'.repeat(14))).toBeDefined()
    expect(errorDocumento('C', '1710034065')).toBeUndefined()
    expect(errorDocumento('C', '17100')).toBeDefined()
    expect(errorDocumento('R', '1710034065001')).toBeUndefined()
  })
})
