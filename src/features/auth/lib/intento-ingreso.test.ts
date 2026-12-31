import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { buildLoginUrl } from '@/features/auth/api/auth.api'
import { borrarIntentoIngreso, crearIntentoIngreso, esIntentoPropio } from '@/features/auth/lib/intento-ingreso'

beforeEach(() => {
  const guardado = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => guardado.get(k) ?? null,
    setItem: (k: string, v: string) => void guardado.set(k, v),
    removeItem: (k: string) => void guardado.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())

it('solo reconoce el último ingreso iniciado en la pestaña y una sola vez', () => {
  const anterior = crearIntentoIngreso()!
  const actual = crearIntentoIngreso()!
  // Formato que admite el backend en /auth/login
  expect(actual).toMatch(/^[A-Za-z0-9_-]{22,64}$/)
  expect(buildLoginUrl('/cuentas', actual)).toBe(`/api/v1/auth/login?return_to=%2Fcuentas&intento=${actual}`)
  expect(esIntentoPropio(anterior)).toBe(false)
  expect(esIntentoPropio(actual)).toBe(true)
  borrarIntentoIngreso()
  expect(esIntentoPropio(actual)).toBe(false)
})

it('rechaza un enlace fabricado cuando no hay ingreso iniciado', () => {
  for (const recibido of [null, '', 'null', 'undefined', crypto.randomUUID()]) {
    expect(esIntentoPropio(recibido)).toBe(false)
  }
})

it('sin almacenamiento no impide el ingreso ni acepta el aviso', () => {
  vi.stubGlobal('sessionStorage', undefined)
  expect(crearIntentoIngreso()).toBeUndefined()
  expect(buildLoginUrl('/cuentas', undefined)).toBe('/api/v1/auth/login?return_to=%2Fcuentas')
  expect(esIntentoPropio('x')).toBe(false)
  expect(borrarIntentoIngreso).not.toThrow()
})
