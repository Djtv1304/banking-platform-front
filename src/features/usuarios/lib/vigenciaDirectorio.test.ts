import { expect, it } from 'vitest'
import { admiteCambioDirectorio, fechaDirectorio, horaQuito, rolesDirectorio } from '@/features/usuarios/lib/vigenciaDirectorio'

it('conserva todos los roles y solo usa el rol individual cuando falta la lista', () => {
  expect(rolesDirectorio({ roles: ['ADMIN', 'CAJERO'], rol: 'ADMIN' })).toEqual(['ADMIN', 'CAJERO'])
  expect(rolesDirectorio({ roles: [], rol: 'ADMIN' })).toEqual([])
  expect(rolesDirectorio({ rol: 'CAJERO' })).toEqual(['CAJERO'])
  expect(rolesDirectorio({ rol: null })).toEqual([])
  expect(rolesDirectorio({ rol: 'NUEVO_ROL' })).toBeUndefined()
})

it('respeta el cambio de día de Quito y conserva la precisión del límite original', () => {
  const original = '2027-01-01T03:10:21.123456Z'
  const local = horaQuito(original)
  expect(local).toBe('2026-12-31T22:10')
  expect(fechaDirectorio(local, original)).toBe(original)
  expect(fechaDirectorio('2027-01-01T00:00', original)).toBe('2027-01-01T00:00:00-05:00')
})

it('distingue un límite vacío del valor precargado', () => {
  expect(horaQuito(null)).toBe('')
  expect(fechaDirectorio('', null)).toBeUndefined()
  expect(fechaDirectorio('', '2026-01-01T00:00:00Z')).toBeUndefined()
})

it('admite cambiar la vigencia de un invitado solo si tiene un rol', () => {
  expect(admiteCambioDirectorio({ roles: ['CAJERO'], rol: 'CAJERO', vinculado: false })).toBe(true)
  expect(admiteCambioDirectorio({ roles: ['CAJERO', 'ASESOR'], rol: 'CAJERO', vinculado: false })).toBe(false)
  expect(admiteCambioDirectorio({ roles: ['CAJERO', 'ASESOR'], rol: 'CAJERO', vinculado: true })).toBe(true)
  expect(admiteCambioDirectorio({ rol: 'NUEVO_ROL', vinculado: true })).toBe(false)
})
