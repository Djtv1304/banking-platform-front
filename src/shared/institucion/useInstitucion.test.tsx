import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { apiClient } from '@/shared/api'

const sesion = vi.hoisted(() => ({ id: null as string | null }))
// En el render estático zustand entrega su estado inicial: aquí se controla a mano
vi.mock('@/shared/lib/organizacion-sesion', () => ({
  useOrganizacionSesion: (selector: (estado: typeof sesion) => unknown) => selector(sesion),
}))

import { useInstitucion } from '@/shared/institucion/useInstitucion'

const presentacion = (nombre: string) => ({ nombre, sitioWeb: null, logoUrl: null, origen: 'ENTIDAD' as const })
const Nombre = () => <p>{useInstitucion().nombre}</p>
const pintar = (cache: QueryClient) => renderToStaticMarkup(<QueryClientProvider client={cache}><Nombre /></QueryClientProvider>)

afterEach(() => {
  vi.restoreAllMocks()
  sesion.id = null
})

describe('Nombre de la cooperativa', () => {
  it('con sesión es el de su cooperativa y nunca el de otra', () => {
    const cache = new QueryClient()
    cache.setQueryData(['institucion'], presentacion('General'))
    cache.setQueryData(['institucion', 'org_a'], presentacion('Cooperativa A'))
    expect(pintar(cache)).toBe('<p>General</p>')
    sesion.id = 'org_a'
    expect(pintar(cache)).toBe('<p>Cooperativa A</p>')
    sesion.id = 'org_b'
    expect(pintar(cache)).toBe('<p>Sistema de gestión</p>')
    cache.clear()
  })

  it.each([[null, '/api/v1/institucion'], ['org_b', '/api/v1/institucion/sesion']])('consulta según la sesión %s', async (id, url) => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 200, data: presentacion('Uno') })
    sesion.id = id
    const cache = new QueryClient()
    pintar(cache)
    await cache.getQueryCache().getAll()[0].fetch()
    expect(get).toHaveBeenCalledWith(url, expect.anything())
    cache.clear()
  })
})
