import { describe, expect, it } from 'vitest'

import { CELULAR_PREFIJO, formatearCelular, normalizarCelular } from '@/features/clientes/lib/celular'

describe('normalizarCelular', () => {
  it('no quita el 0: el prefijo +593 ya reemplaza el 0 local, así que sobra y se rechaza', () => {
    expect(normalizarCelular('0991234567')).toBe('099123456')
  })

  it('quita el prefijo internacional y todo lo que no es dígito', () => {
    expect(normalizarCelular('+593 99 123 4567')).toBe('991234567')
    expect(normalizarCelular('(593) 99-123-4567')).toBe('991234567')
  })

  it('no admite más de 9 dígitos', () => {
    expect(normalizarCelular('99123456789')).toBe('991234567')
    expect(normalizarCelular('+593 99 123 456789')).toBe('991234567')
  })

  it('devuelve vacío si no hay dígitos', () => {
    expect(normalizarCelular('abc')).toBe('')
  })
})

describe('formatearCelular', () => {
  it('agrupa los 9 dígitos como 99 123 4567', () => {
    expect(formatearCelular('991234567')).toBe('99 123 4567')
  })

  it('formatea mientras se escribe, sin espacios sobrantes', () => {
    expect(formatearCelular('99')).toBe('99')
    expect(formatearCelular('9912')).toBe('99 12')
    expect(formatearCelular('')).toBe('')
  })
})

describe('CELULAR_PREFIJO', () => {
  it('es el código de Ecuador en E.164', () => {
    expect(CELULAR_PREFIJO).toBe('+593')
  })
})
