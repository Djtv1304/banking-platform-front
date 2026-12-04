import { describe, expect, it, vi } from 'vitest'

import { puedeVerEstadoCuenta, ROLES_ESTADO_CUENTA } from '@/features/cuenta/lib/permisos'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

describe('cuenta/lib/permisos · puedeVerEstadoCuenta', () => {
  it('permite la acción para los roles autorizados', () => {
    for (const rol of ROLES_ESTADO_CUENTA) {
      expect(puedeVerEstadoCuenta([rol])).toBe(true)
    }
    expect(puedeVerEstadoCuenta([' asesor '])).toBe(true)
    expect(puedeVerEstadoCuenta(['AUDITOR', 'CUMPLIMIENTO'])).toBe(true)
  })

  it('oculta la acción para roles no autorizados o ausencia de roles', () => {
    expect(puedeVerEstadoCuenta(['AUDITOR'])).toBe(false)
    expect(puedeVerEstadoCuenta(['CONTADOR'])).toBe(false)
    expect(puedeVerEstadoCuenta(['cliente'])).toBe(false)
    expect(puedeVerEstadoCuenta([])).toBe(false)
    expect(puedeVerEstadoCuenta(undefined)).toBe(false)
    expect(puedeVerEstadoCuenta(null)).toBe(false)
  })
})
