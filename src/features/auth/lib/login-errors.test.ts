import { afterEach, expect, it, vi } from 'vitest'
import { horaYFechaEcuador } from '@/shared/i18n/formats'
import { getLoginErrorMessage } from '@/features/auth/lib/login-errors'

afterEach(() => { vi.useRealTimers() })

it('convierte el vencimiento del callback a Ecuador, incluso al cambiar de año', () => {
  vi.useFakeTimers().setSystemTime(new Date('2026-01-01T01:00:00Z'))
  const aviso = getLoginErrorMessage('BLOQUEO_TEMPORAL', '2026-01-01T02:15:32.123456+00:00')
  expect(aviso?.mensaje).toBe('Acceso bloqueado temporalmente')
  expect(horaYFechaEcuador('es', aviso!.bloqueoHasta!)).toEqual({
    hora: '21:15:32', fecha: '31 de diciembre de 2025',
  })
  expect(horaYFechaEcuador('en', Date.parse('2026-01-01T05:00:00Z')).hora).toBe('00:00:00')
})

it('mantiene el aviso genérico sin confirmación, zona explícita o vencimiento futuro', () => {
  vi.useFakeTimers().setSystemTime(new Date('2026-01-01T01:00:00Z'))
  const generico = getLoginErrorMessage('CREDENCIALES_INVALIDAS')
  for (const hasta of [null, '', 'texto', '2026-02-30T12:00:00Z', '2026-01-01T10:00:00',
    '2026-01-01T01:00:00Z', '2026-01-01T00:59:59Z']) {
    expect(getLoginErrorMessage('BLOQUEO_TEMPORAL', hasta)).toEqual(generico)
  }
  expect(getLoginErrorMessage('CREDENCIALES_INVALIDAS', '2026-01-01T02:00:00Z')).toEqual(generico)
})
