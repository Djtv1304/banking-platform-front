import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { listarVinculosPersonales } from '@/features/clientes/api/vinculos-personales'
import { VinculosPersonalesCliente } from '@/features/clientes/components/VinculosPersonalesCliente'

const sesion = vi.hoisted(() => ({ roles: ['ASESOR'] }))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', async (original) => ({
  ...await original<typeof import('@/features/auth')>(),
  useAuthStore: (elegir: (estado: unknown) => unknown) => elegir({ user: { roles: sesion.roles, permisos: [] } }),
}))

const vinculo = (idRelacion: number, tipo: string) =>
  ({ idRelacion, idClienteRelacionado: 9, tipo, nombre: `Persona ${idRelacion}`, fechaInicio: '2026-12-01', fechaFin: null })

function render(vinculos: unknown[]) {
  const cache = new QueryClient()
  cache.setQueryData(['clientes', 42, 'vinculos-personales'], vinculos)
  return renderToStaticMarkup(<QueryClientProvider client={cache}><VinculosPersonalesCliente id={42} editable admiteConyuge /></QueryClientProvider>)
}

afterEach(() => vi.restoreAllMocks())

describe('Vínculos que llevan el crédito al Consejo', () => {
  it('lee los tipos que añade BPM-I01.2', async () => {
    const datos = [vinculo(1, 'SujetoCupo'), vinculo(2, 'Vinculado'), vinculo(3, 'Conyuge')]
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: datos })
    await expect(listarVinculosPersonales(42)).resolves.toEqual(datos)
  })

  it('solo ofrece terminarlos a ADMIN; los demás vínculos siguen igual', () => {
    const datos = [vinculo(1, 'SujetoCupo'), vinculo(2, 'Vinculado'), vinculo(3, 'Referencia')]
    sesion.roles = ['ASESOR']
    const asesor = render(datos)
    expect(asesor).toMatch(/Persona 1<\/p><p[^>]*>Sujeto a cupo<\/p>/)
    expect(asesor.match(/Sus créditos los aprueba el Consejo de Administración/g)).toHaveLength(2)
    expect(asesor.match(/Finalizar vínculo/g)).toHaveLength(1)
    sesion.roles = ['ADMIN']
    expect(render(datos).match(/Finalizar vínculo/g)).toHaveLength(3)
  })
})
