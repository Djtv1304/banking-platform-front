import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { DetalleCuentaPage } from '@/features/cuenta/pages/DetalleCuentaPage'
import { TranslationScope } from '@/shared/i18n/translation-scope'

const sesion = vi.hoisted(() => ({ roles: ['CAJERO'], permisos: [] as string[], idAgencia: '001' }))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/features/auth')>(),
  useAuthStore: (selector: (estado: { user: typeof sesion }) => unknown) => selector({ user: sesion }),
  usePuedeFuncion: (_funcion: string, anterior: boolean) => anterior,
}))
vi.mock('@/features/auditoria', () => ({ PestanaHistorial: () => null }))
vi.mock('@/features/cuenta/pages/MovimientosCuentaPage', () => ({ MovimientosCuenta: () => null }))
vi.mock('@/features/cuenta/hooks/useCupos', () => ({ usePermisosCupos: () => ({ ver: false }) }))
vi.mock('@/features/cuenta/hooks/useCuentas', () => ({
  useCuenta: () => ({
    isError: false, isPending: false,
    data: { idCuenta: 5, numeroCuenta: '0020000005', idCliente: 9, idProducto: 1, idAgencia: '002', tipoCuenta: 'Ahorro', estado: 'ACTIVA' },
  }),
  useSaldoCuenta: () => ({ isPending: true, isFetching: true }),
  useNombresCuenta: () => ({ producto: () => 'Ahorro', agencia: (id: string) => id }),
  useAutorizadosCuenta: vi.fn(),
  useIdCliente: vi.fn(),
}))

const render = () => renderToStaticMarkup(
  <TranslationScope.Provider value="es">
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/cuentas/5']}>
        <Routes><Route path="/cuentas/:idCuenta" element={<DetalleCuentaPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>
  </TranslationScope.Provider>,
)

it('el cajero consulta una cuenta de otra agencia sin acciones de operación; el asesor no gana acceso', () => {
  const cajero = render()
  for (const pestana of ['Autorizados', 'Historial', 'Intereses']) expect(cajero).toContain(`>${pestana}</button>`)
  for (const accion of ['Retenciones', 'Cierre', 'Bloquear', 'Cambiar subproducto', 'Anular apertura']) expect(cajero).not.toContain(accion)
  sesion.roles = ['ASESOR']
  expect(render()).not.toContain('>Autorizados</button>')
})
