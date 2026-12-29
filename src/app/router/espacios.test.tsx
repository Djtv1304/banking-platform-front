import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sesion = vi.hoisted(() => ({ user: null as null | Record<string, unknown> }))
vi.mock('react-router', async (original) => ({
  ...(await original<typeof import('react-router')>()),
  // En el render estático Navigate no hace nada: se deja a la vista a dónde iba
  Navigate: ({ to }: { to: string }) => <i data-ir={to} />,
}))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/shared/institucion', () => ({ InstitucionDocumentTitle: () => null }))
vi.mock('@/app/layouts/encabezado', () => ({ UserMenu: () => null }))
vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  AvisoInactividad: () => null,
  useAuthStatus: () => 'authenticated',
  useAuthStore: (selector: (estado: typeof sesion) => unknown) => selector(sesion),
}))

import { ElegirEspacioPage } from '@/app/layouts/ElegirEspacioPage'
import { RequireAuth } from '@/app/router/guards'

const entrar = (ruta: string) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route element={<RequireAuth />}><Route path="*" element={<p>pantalla</p>} /></Route>
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)
const elegir = () => renderToStaticMarkup(<MemoryRouter><ElegirEspacioPage /></MemoryRouter>)

describe('elección de espacio y módulos en las rutas', () => {
  beforeEach(() => { sesion.user = { roles: ['ADMIN'], modulos: ['clientes'] } })

  it('quien administra la plataforma elige; los demás van directo al core', () => {
    expect(elegir()).toContain('data-ir="/"')
    sesion.user = { roles: ['ADMIN'], administradorPlataforma: true }
    expect(elegir()).toContain('href="/plataforma/entidades"')
    expect(elegir()).toContain('href="/"')
  })

  it('la URL de un módulo no contratado vuelve al inicio aunque el rol sea ADMIN', () => {
    expect(entrar('/cuentas')).toBe('<i data-ir="/"></i>')
    expect(entrar('/clientes-busqueda')).toBe('<p>pantalla</p>')
  })
})
