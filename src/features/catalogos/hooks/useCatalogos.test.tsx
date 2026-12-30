import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { getSistemasAmortizacion } from '@/features/catalogos/api/catalogos.api'
import type { SistemaAmortizacion } from '@/features/catalogos/api/catalogos.contract'
import { useSistemasAmortizacion } from '@/features/catalogos/hooks/useCatalogos'

vi.mock('@/features/catalogos/api/catalogos.api', () => ({
  getSistemasAmortizacion: vi.fn(),
}))

function Selector() {
  return useSistemasAmortizacion().data.map(({ nombre }) => nombre).join(', ')
}

it('actualiza los sistemas de amortización al volver al formulario dentro de la misma sesión', async () => {
  const cliente = new QueryClient()
  const queryKey = ['catalogos', 'sistemas-amortizacion']
  const anterior = { codigo: 'ANTERIOR', nombre: 'Sistema vencido', descripcion: 'Sistema de prueba' }
  const vigente = { codigo: 'VIGENTE', nombre: 'Sistema vigente', descripcion: 'Sistema de prueba' }
  vi.mocked(getSistemasAmortizacion).mockResolvedValue([vigente])

  renderToStaticMarkup(
    <QueryClientProvider client={cliente}>
      <Selector />
    </QueryClientProvider>,
  )
  const consulta = cliente.getQueryCache().find<SistemaAmortizacion[]>({ queryKey })
  cliente.setQueryData(queryKey, [anterior])
  const observador = new QueryObserver(cliente, { ...consulta?.options, queryKey })
  const desuscribir = observador.subscribe(() => {})
  try {
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual([vigente]))
  } finally {
    desuscribir()
    cliente.clear()
  }
})
