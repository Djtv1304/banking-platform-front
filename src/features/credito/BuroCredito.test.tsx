import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import { consultarBuro, obtenerBuroVigente } from '@/features/clientes/api/buro-credito'
import { BuroCredito } from '@/features/credito/BuroCredito'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/shared/api', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/shared/api')>(),
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

const reporte = {
  idReporte: 31,
  idCliente: 42,
  score: 720,
  diasMoraMaxima: 15,
  operacionesCastigadas: 0,
  deudaSistema: '1234567890123456.78',
  historialPositivo: 24,
  historialFraude: false,
  fechaConsulta: '2026-11-30T02:00:00Z',
  fechaReporte: '2026-11-29',
  vigenteHasta: '2026-12-28',
  origen: 'Simulado',
}
const clave = ['creditos', 'buro-vigente', 42, undefined, undefined]

function render(cache: QueryClient) {
  return renderToStaticMarkup(<QueryClientProvider client={cache}><BuroCredito idCliente={42} /></QueryClientProvider>)
}

beforeEach(() => vi.clearAllMocks())

describe('Buró de crédito', () => {
  it('consulta el reporte vigente y confirma consentimiento al solicitar uno nuevo', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: reporte, status: 200 })
    vi.mocked(apiClient.post).mockResolvedValue({ data: reporte, status: 201 })
    await expect(obtenerBuroVigente(42)).resolves.toEqual(reporte)
    await expect(consultarBuro(42)).resolves.toEqual(reporte)
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/creditos/clientes/42/buro/vigente', { signal: undefined })
    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/creditos/buro/consultas', {
      idCliente: 42, consentimientoTitular: true,
    })
  })

  it('rechaza un reporte de otro cliente', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { ...reporte, idCliente: 7 }, status: 200 })
    await expect(obtenerBuroVigente(42)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('muestra los valores de solo lectura, con origen y vigencia', async () => {
    const cache = new QueryClient()
    vi.mocked(apiClient.get).mockResolvedValue({ data: reporte, status: 200 })
    await cache.fetchQuery({ queryKey: clave, queryFn: () => obtenerBuroVigente(42) })
    const html = render(cache)
    expect(html).toContain('Simulado')
    expect(html).toContain('720')
    expect(html).toContain('1.234.567.890.123.456,78')
    expect(html).toContain('28 de diciembre de 2026')
    expect(html).not.toContain('<input')
  })

  it.each([
    [404, 'BURO_SIN_REPORTE_VIGENTE', 'Consultar buró', true],
    [422, 'CONSENTIMIENTO_REQUERIDO', 'debe registrar su consentimiento', false],
    [403, 'SIN_ACCESO_AGENCIA', 'Reintentar', false],
  ])('maneja %s %s según el consentimiento y el acceso', async (status, code, fragmento, consultar) => {
    const cache = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
    await cache.prefetchQuery({
      queryKey: clave,
      queryFn: () => Promise.reject(new ApiError('La consulta no se pudo completar.', status, code)),
    })
    const html = render(cache)
    expect(html).toContain(fragmento)
    expect(html.includes('Consultar buró')).toBe(consultar)
  })
})
