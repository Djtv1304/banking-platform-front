import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'

import { VinculosPersonalesCliente } from '@/features/clientes/components/VinculosPersonalesCliente'
import { TranslationScope } from '@/shared/i18n/translation-scope'

const sesion = vi.hoisted(() => ({
  idOrganizacion: 'organizacion-a', idUsuario: 'asesor-a', roles: ['ASESOR'],
}))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (estado: { user: typeof sesion }) => unknown) => selector({ user: sesion }),
}))
vi.mock('@/features/clientes/api/tipos-relacion', () => ({ useTiposRelacion: () => ({ data: [] }) }))
vi.mock('@/features/clientes/components/FirmantesCliente', () => ({ SelectorPersona: () => null }))

beforeEach(() => {
  sesion.idOrganizacion = 'organizacion-a'
  sesion.roles = ['ASESOR']
})

function render(cache: QueryClient) {
  return renderToStaticMarkup(
    <TranslationScope.Provider value="es">
      <QueryClientProvider client={cache}>
        <VinculosPersonalesCliente id={45} editable admiteConyuge />
      </QueryClientProvider>
    </TranslationScope.Provider>,
  )
}

it('muestra el vínculo regulado, restringe su fin y aísla su caché por organización', () => {
  const cache = new QueryClient()
  cache.setQueryData(['clientes', 45, 'vinculos-personales', 'organizacion-a', 'asesor-a'], [{
    idRelacion: 99, idClienteRelacionado: 123, tipo: 'SujetoCupo', nombre: 'Persona QA',
    fechaInicio: '2026-12-20', fechaFin: null,
  }])
  const asesor = render(cache)
  expect(asesor).toContain('Sujeto a cupo')
  expect(asesor).toContain('Los créditos de ambas personas los aprueba el Consejo de Administración')
  expect(asesor).not.toContain('Finalizar vínculo')
  sesion.roles = ['ADMIN']
  expect(render(cache)).toContain('Finalizar vínculo')
  sesion.idOrganizacion = 'organizacion-b'
  expect(render(cache)).not.toContain('Persona QA')
})
