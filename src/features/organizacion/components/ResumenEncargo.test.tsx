import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { ResumenEncargo } from '@/features/organizacion/components/ResumenEncargo'

vi.mock('@/features/auth', () => ({ hasAnyRole: () => true, useAuthStore: () => true }))
vi.mock('@/features/usuarios', () => ({
  ROLES_GESTION_USUARIOS: ['ADMIN'],
  useUsuario: (id: number | null) => ({ data: id === 31 ? { nombres: 'Ana', apellidos: 'QA' } : undefined }),
  nombreCompleto: (u: { nombres: string; apellidos: string }) => `${u.nombres} ${u.apellidos}`,
}))

it('quien aprueba ve el nombre de las partes, o su id si no puede consultarlas', () => {
  const html = renderToStaticMarkup(<ResumenEncargo datos={{ idDelegante: 31, idSustituto: 32, desde: '2027-01-01', hasta: '2027-01-05', motivo: 'Vacaciones' }} />)
  expect(html).toContain('Ana QA')
  expect(html).toContain('Usuario #32')
  expect(html).toContain('Vacaciones')
})
