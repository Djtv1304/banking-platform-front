import { expect, it } from 'vitest'
import { puedeConsultarDetalle } from '@/features/cuenta/lib/alcance'

it('limita el detalle entre agencias según los roles de CTA-03', () => {
  for (const roles of [['ASESOR'], ['ADMIN', 'ASESOR']]) {
    const usuario = { roles, idAgencia: '01' }
    expect(puedeConsultarDetalle(usuario, '01')).toBe(true)
    expect(puedeConsultarDetalle(usuario, '02')).toBe(false)
  }
  expect(puedeConsultarDetalle({ roles: ['ADMIN'] }, '02')).toBe(true)
  for (const roles of [['CAJERO'], ['ADMIN', 'CAJERO']]) {
    expect(puedeConsultarDetalle({ roles, idAgencia: '01' }, '02')).toBe(true)
  }
  expect(puedeConsultarDetalle(null, '02')).toBe(false)
})
