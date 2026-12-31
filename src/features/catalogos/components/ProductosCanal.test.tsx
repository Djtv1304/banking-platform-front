import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ProductosCanal } from '@/features/catalogos/components/ProductosCanal'

const usuario = vi.hoisted(() => ({ idOrganizacion: 'org_a', idUsuario: 'asesor', permisos: ['prd-consultar'] }))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (store: { user: typeof usuario }) => unknown) => selector({ user: usuario }),
  usePuedeFuncion: (_funcion: string, tienePermiso: boolean) => tienePermiso,
}))

function renderizar(idCanal = 7) {
  const cliente = new QueryClient()
  cliente.setQueryData(['catalogos', 'productos-por-canal', 'org_a', 'asesor', 7, 0], {
    fecha: '2026-12-31',
    subproductos: [{ idSubProducto: 29, producto: 'Ahorros', subproducto: 'Cuenta propia', cupoVigente: true }],
    siguiente: null,
  })
  return renderToStaticMarkup(
    <QueryClientProvider client={cliente}>
      <MemoryRouter><ProductosCanal idCanal={idCanal} /></MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  usuario.idOrganizacion = 'org_a'
  usuario.permisos = ['prd-consultar']
})

describe('productos por canal', () => {
  it('muestra la vigencia y abre el editor existente de cupos', () => {
    const html = renderizar()
    expect(html).toContain('Cuenta propia')
    expect(html).toContain('Cupo vigente')
    expect(html).toContain('/productos/subproductos/29/condiciones?tab=cupos')
  })

  it('solo consulta con permiso y no reutiliza otra organización o canal', () => {
    expect(renderizar(9)).not.toContain('Cuenta propia')
    usuario.idOrganizacion = 'org_b'
    expect(renderizar()).not.toContain('Cuenta propia')
    usuario.permisos = []
    expect(renderizar()).toBe('')
  })
})
