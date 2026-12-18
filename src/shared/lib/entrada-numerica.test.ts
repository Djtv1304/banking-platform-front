import { describe, expect, it } from 'vitest'
import { admiteEdicionNumerica, normalizarMontoEcuador } from '@/shared/lib/entrada-numerica'

describe('entradas de Caja y Contabilidad', () => {
  it('conserva los ceros de identificadores y admite montos con agrupación ecuatoriana', () => {
    expect(admiteEdicionNumerica('00021', 'entero')).toBe(true)
    expect(admiteEdicionNumerica('25.000,00', 'moneda')).toBe(true)
    expect(normalizarMontoEcuador('25.000,00', 13)).toBe('25000.00')
    expect(normalizarMontoEcuador('10.50', 13)).toBe('10.50')
  })

  it('respeta escala y rangos de tarifas y exoneraciones sin recortar', () => {
    expect(admiteEdicionNumerica('99999999,9999', 'tarifa')).toBe(true)
    expect(admiteEdicionNumerica('0.00001', 'tarifa')).toBe(false)
    expect(admiteEdicionNumerica('100,0001', 'tarifaPorcentual')).toBe(false)
    expect(admiteEdicionNumerica('99,9999', 'tarifaPorcentual')).toBe(true)
    expect(admiteEdicionNumerica('100,00', 'porcentaje')).toBe(true)
    expect(admiteEdicionNumerica('0,123', 'porcentaje')).toBe(false)
    expect(admiteEdicionNumerica('1e2', 'porcentaje')).toBe(false)
    expect(admiteEdicionNumerica('32767', 'cupo')).toBe(true)
    expect(admiteEdicionNumerica('32768', 'cupo')).toBe(false)
  })

  it.each(['1e3', 'NaN', 'Infinity', '-5', '1 2', '2$50', '20,001', '1.24.000,00', '1234.567', '.123', '1..2'])('bloquea %s', texto => {
    expect(admiteEdicionNumerica(texto, 'moneda')).toBe(false)
    expect(normalizarMontoEcuador(texto, 13)).toBeNull()
  })

  it('valida la precisión final y el límite de enteros', () => {
    expect(normalizarMontoEcuador('000012.3456', 13)).toBeNull()
    expect(normalizarMontoEcuador('12345678901234', 13)).toBeNull()
    expect(admiteEdicionNumerica('12.50', 'entero')).toBe(false)
  })
})
