import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { DatoTipoPropio, SelectorTipoPropio } from '@/features/caja/components/SelectorTipoPropio'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const TIPOS = [
  { codigo: 'NAVIDAD', nombre: 'Ahorro navideño', tipoBase: 'Deposito' },
  { codigo: 'AYUDA', nombre: 'Ayuda social', tipoBase: 'Retiro' },
]

function envolver(contenido: React.ReactNode, tipos: unknown = TIPOS) {
  const cliente = new QueryClient()
  cliente.setQueryData(['caja', 'tipos-propios', 7], tipos)
  return renderToStaticMarkup(<QueryClientProvider client={cliente}>{contenido}</QueryClientProvider>)
}
const selector = (valor: string, tipos?: unknown) =>
  envolver(<SelectorTipoPropio id="tipo" idCuenta={7} base="Deposito" valor={valor} alCambiar={vi.fn()} />, tipos)

it('ofrece la operación normal y los tipos propios de esa operación', () => {
  const html = selector('')
  expect(html).toContain('<option value="" selected="">Depósito</option>')
  expect(html).toContain('Ahorro navideño')
  expect(html).not.toContain('Ayuda social')
})

it('no aparece si la cuenta no admite ninguno', () => {
  expect(selector('', [])).toBe('')
  expect(selector('', [TIPOS[1]])).toBe('')
})

it('mantiene a la vista un tipo elegido que dejó de estar disponible', () => {
  expect(selector('NAVIDAD', [])).toContain('<option value="NAVIDAD" selected="">NAVIDAD</option>')
})

it('el resumen nombra el tipo elegido y no dice nada en la operación normal', () => {
  expect(envolver(<DatoTipoPropio idCuenta={7} codigo="NAVIDAD" />)).toContain('Ahorro navideño')
  expect(envolver(<DatoTipoPropio idCuenta={7} codigo={undefined} />)).toBe('')
})
