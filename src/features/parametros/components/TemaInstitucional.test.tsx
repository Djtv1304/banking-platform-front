import type * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { TemaInstitucional } from '@/features/parametros/components/TemaInstitucional'

const estado = vi.hoisted(() => ({ org: 'org_a', color: '#112233' as string | null | undefined, claves: [] as unknown[] }))
const tema = vi.hoisted(() => ({ aplicar: vi.fn(), limpiar: vi.fn() }))
// Sin DOM: el efecto se ejecuta al renderizar
vi.mock('react', async (original) => ({ ...(await original<typeof React>()), useEffect: (efecto: () => void) => efecto() }))
vi.mock('@/features/auth', () => ({
  useAuthStatus: () => 'authenticated',
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { idOrganizacion: estado.org } }),
}))
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown }) => {
    estado.claves.push(queryKey)
    return { data: estado.color === undefined ? undefined : { colorTema: estado.color } }
  },
}))
vi.mock('@/features/parametros/lib/tema-color', () => ({ aplicarTemaInstitucional: tema.aplicar, limpiarTemaInstitucional: tema.limpiar }))

it('consulta el color por cooperativa y quita el anterior mientras no hay uno propio', () => {
  renderToStaticMarkup(<TemaInstitucional />)
  expect(tema.aplicar).toHaveBeenCalledWith('#112233')
  estado.org = 'org_b'
  estado.color = undefined
  renderToStaticMarkup(<TemaInstitucional />)
  expect(tema.limpiar).toHaveBeenCalledOnce()
  expect(estado.claves).toEqual([['parametros', 'tema', 'org_a'], ['parametros', 'tema', 'org_b']])
})
