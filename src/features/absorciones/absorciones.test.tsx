import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { simulacionSchema } from '@/features/absorciones/api/absorciones.contract'
import { Asistente } from '@/features/absorciones/components/Asistente'

// Sin navegador: el tema y la sesión no se cargan
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', () => ({ useAuthStore: () => true }))
vi.mock('@/features/absorciones/api/absorciones.api', () => ({}))

// Cifras de ejemplo del criterio de PAR-I09
function pintar(diferencia: string, puedeConfirmar: boolean) {
  const cliente = new QueryClient()
  cliente.setQueryData(['absorciones', 1, 'simulacion'], simulacionSchema.parse({
    clientes: 5, nuevos: 4, unidos: 1, cuentas: 5, totalCuentas: '500.50', totalDeudor: '500.50', totalAcreedor: '500.50',
    cuadre: [{ codigoCuenta: '210135', saldoBalance: '500.50', saldoAnexo: '500.50', diferencia }],
    sinEquivalencia: [], hallazgos: [], repetidos: [{ numeroFila: 1, numeroAnterior: 'A-1' }], puedeConfirmar,
  }))
  const html = renderToStaticMarkup(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <Asistente absorcion={{ idAbsorcion: 1, codigoOrigen: 'X', nombreOrigen: 'Sintética', fechaCorte: '2026-01-31', estado: 'SIMULADA', anexos: [] }} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const boton = /<button[^>]*>Pedir aprobación del corte<\/button>/.exec(html)?.[0] ?? ''
  return { html, deshabilitado: / disabled=""/.test(boton), boton }
}

describe('absorción de entidades', () => {
  it('con un centavo de diferencia no deja confirmar y señala la cuenta', () => {
    const { html, deshabilitado } = pintar('0.01', false)
    expect(html).toContain('No se puede confirmar todavía')
    expect(html).toMatch(/text-destructive"><td[^>]*>210135</)
    expect(deshabilitado).toBe(true)
  })

  it('cuadrada y preparada permite pedir el corte', () => {
    const { html, deshabilitado, boton } = pintar('0.00', true)
    expect(html).toContain('Cuadra y se puede confirmar')
    expect(boton).not.toBe('')
    expect(deshabilitado).toBe(false)
  })
})
