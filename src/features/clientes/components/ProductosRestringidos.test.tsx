import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { requisitosAportesKey } from '@/features/clientes/api/requisitos-aportes'
import { ProductosRestringidos } from '@/features/clientes/components/ProductosRestringidos'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const mostrar = (datos: unknown) => {
  const cliente = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  cliente.setQueryData(requisitosAportesKey(42), datos)
  return renderToStaticMarkup(<QueryClientProvider client={cliente}><ProductosRestringidos idCliente={42} /></QueryClientProvider>)
}

describe('GOB-I03 · productos restringidos por aportes', () => {
  it('nombra el producto y lo que falta', () => {
    const html = mostrar([{ idSubProducto: 13, nombre: 'Crédito de consumo', motivos: [{ codigo: 'APORTE_MINIMO_NO_CUMPLIDO', detalle: 'Le faltan USD 20.00 de aportes.' }] }])
    expect(html).toContain('Crédito de consumo')
    expect(html).toContain('Le faltan USD 20.00 de aportes.')
    expect(html).not.toContain('APORTE_MINIMO_NO_CUMPLIDO')
  })
  it('no ocupa lugar cuando cumple todo', () => expect(mostrar([])).toBe(''))
})
