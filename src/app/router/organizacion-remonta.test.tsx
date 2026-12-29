import type { ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import type * as Auth from '@/features/auth'
import { RequireAuth } from '@/app/router/guards'

const sesion = vi.hoisted(() => ({ org: 'org_a' }))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof Auth>()),
  useAuthStatus: () => 'authenticated',
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { idOrganizacion: sesion.org } }),
}))

it('las pantallas privadas se montan de nuevo al cambiar de cooperativa', () => {
  const claves: (string | null)[] = []
  function Sonda() {
    claves.push((RequireAuth() as ReactElement).key)
    return null
  }
  for (const org of ['org_a', 'org_b']) {
    sesion.org = org
    renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Sonda /></MemoryRouter></QueryClientProvider>)
  }
  expect(claves).toEqual(['org_a', 'org_b'])
})
