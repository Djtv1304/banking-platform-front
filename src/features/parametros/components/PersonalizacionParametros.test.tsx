import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PersonalizacionParametros } from '@/features/parametros/components/PersonalizacionParametros'

const sesion = vi.hoisted(() => ({ idOrganizacion: 'entidad-a', idUsuario: 'qa', roles: ['ADMIN'] }))
vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (s: { user: typeof sesion }) => unknown) => selector({ user: sesion }),
  usePuedeFuncion: (_permiso: string, anterior: boolean) => anterior,
}))
vi.mock('@/shared/i18n/language-store', () => ({
  LOCALES: { es: 'es-EC', en: 'en-US' },
  useLanguageStore: (selector: (s: { language: string }) => unknown) => selector({ language: 'es' }),
}))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

function renderizar(cache: QueryClient) {
  return renderToStaticMarkup(<QueryClientProvider client={cache}>
    <PersonalizacionParametros titulo="Parámetros" />
  </QueryClientProvider>)
}

beforeEach(() => {
  sesion.idOrganizacion = 'entidad-a'
  sesion.roles = ['ADMIN']
})

describe('PersonalizacionParametros', () => {
  it('presenta el título y ayuda propios como texto y no los reutiliza en otra entidad', () => {
    const cache = new QueryClient()
    cache.setQueryData(['personalizacion', 'entidad-a', 'qa', 'es', 'etiquetas'], [
      { clave: 'parametros.titulo', texto: 'Título de entidad A' },
    ])
    cache.setQueryData(['personalizacion', 'entidad-a', 'qa', 'es', 'parametros', '1'], {
      texto: '<b>Ayuda de entidad A</b>', manualClave: null,
    })
    const salidaA = renderizar(cache)
    expect(salidaA).toContain('Título de entidad A')
    expect(salidaA).toContain('&lt;b&gt;Ayuda de entidad A&lt;/b&gt;')
    sesion.idOrganizacion = 'entidad-b'
    expect(renderizar(cache)).not.toContain('entidad A')
  })

  it('ofrece edición solo a un administrador autorizado', () => {
    const cache = new QueryClient()
    expect(renderizar(cache)).toContain('Personalizar esta pantalla')
    expect(renderizar(cache)).toContain('Personalizar la ficha del cliente')
    sesion.roles = ['ASESOR']
    expect(renderizar(cache)).not.toContain('Personalizar esta pantalla')
    expect(renderizar(cache)).not.toContain('Personalizar la ficha del cliente')
  })

  it('muestra únicamente el manual de la versión vinculada a la entidad', () => {
    const cache = new QueryClient()
    const clave = ['personalizacion', 'entidad-a', 'qa', 'es', 'parametros', '1']
    cache.setQueryData(clave, { texto: 'Ayuda de entidad A', manualClave: 'parametros-v1' })
    expect(renderizar(cache)).toContain('Manual de Parámetros · Versión 1')
    cache.setQueryData(clave, { texto: 'Ayuda de entidad A', manualClave: 'parametros-v2' })
    expect(renderizar(cache)).not.toContain('Manual de Parámetros · Versión 1')
    cache.setQueryData(clave, { texto: 'Ayuda de entidad A', manualClave: 'parametros-v1' })
    sesion.idOrganizacion = 'entidad-b'
    expect(renderizar(cache)).not.toContain('Manual de Parámetros · Versión 1')
  })
})
