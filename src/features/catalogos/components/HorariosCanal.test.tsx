import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'

import { HorariosCanal } from '@/features/catalogos/components/HorariosCanal'

const sesion = vi.hoisted(() => ({ idOrganizacion: 'org_a', idUsuario: 'user_a', permisos: [] }))

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (store: { user: typeof sesion }) => unknown) => selector({ user: sesion }),
  usePuedeFuncion: (_funcion: string, anterior: boolean) => anterior,
}))
vi.mock('@/features/catalogos/hooks/useCatalogos', () => ({
  useCanales: () => ({ data: [{ idCanal: 17, nombreCanal: 'Ventanilla' }] }),
}))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

function renderizar(puedeEditar: boolean) {
  const cliente = new QueryClient()
  cliente.setQueryData(['catalogos', 'horarios-canal', 'org_a', 'user_a', 17], [
    { diaIso: 1, abreMinuto: 480, cierraMinuto: 1020 },
  ])
  return renderToStaticMarkup(
    <QueryClientProvider client={cliente}>
      <HorariosCanal puedeEditar={puedeEditar} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  sesion.idOrganizacion = 'org_a'
  sesion.idUsuario = 'user_a'
})

it('consulta el horario sin exponer edición al lector', () => {
  const html = renderizar(false)
  expect(html).toContain('08:00 – 17:00')
  expect(html).not.toContain('<form')
})

it('permite editar al operador autorizado', () => {
  const html = renderizar(true)
  expect(html).toContain('<form')
  expect(html).toContain('name="abre"')
})

it('aísla la consulta por organización e identidad', () => {
  sesion.idOrganizacion = 'org_b'
  expect(renderizar(true)).not.toContain('08:00 – 17:00')
  sesion.idOrganizacion = 'org_a'
  sesion.idUsuario = 'user_b'
  expect(renderizar(true)).not.toContain('08:00 – 17:00')
})
