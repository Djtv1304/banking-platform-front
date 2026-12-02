import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { BalanceComprobacion } from '@/features/contabilidad/api/libros.contract'
import { ResultadoBalance } from '@/features/contabilidad/components/ResultadoBalance'
import { BalanceComprobacionPage } from '@/features/contabilidad/pages/BalanceComprobacionPage'

const fila = (idCuentaContable: number, codigoCuenta: string, nombreCuenta: string, saldoFinal: number) => ({
  idCuentaContable,
  codigoCuenta,
  nombreCuenta,
  naturaleza: 'DEUDORA',
  nivel: codigoCuenta.length,
  saldoInicial: 0,
  debitos: saldoFinal,
  creditos: 0,
  saldoFinal,
})

const balance: BalanceComprobacion = {
  fechaDesde: '2026-12-01',
  fechaHasta: '2026-12-02',
  idAgencia: null,
  nivel: 6,
  cuentas: [fila(1, '11', 'Fondos disponibles', 500), fila(2, '110105', 'Efectivo', 500)],
  totales: { debitos: 500, creditos: 500, activo: 500, pasivo: 300, patrimonio: 150, ingresos: 80, gastos: 30, resultado: 50, cuadra: true },
}

const estado = vi.hoisted(() => ({ balance: {} as Record<string, unknown> }))

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { idAgencia: '001', alcanceGlobal: true, accesoTodasAgencias: true } }) }))
vi.mock('@/features/contabilidad/hooks/useLibros', () => ({ useBalanceComprobacion: () => estado.balance }))
vi.mock('@/features/catalogos', () => ({
  useAgencias: () => ({ data: [{ idAgencia: '001', nombre: 'Matriz' }], isLoading: false, isError: false }),
}))
vi.mock('@/shared/ui', async () => ({
  FechaInput: (await import('@/shared/ui/fecha-input')).FechaInput,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Badge: ({ children }: ComponentProps<'span'>) => <span>{children}</span>,
  Label: ({ children }: ComponentProps<'label'>) => <label>{children}</label>,
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: ({ texto }: { texto: string }) => <div>{texto}</div>,
}))

beforeEach(() => {
  estado.balance = { isPending: true, isError: false, isFetching: false }
})

describe('BalanceComprobacionPage', () => {
  it('antes de consultar muestra solo el formulario, con subcuenta por defecto', () => {
    const pagina = renderToStaticMarkup(<MemoryRouter><BalanceComprobacionPage /></MemoryRouter>)
    expect(pagina).toContain('Balance de comprobación')
    expect(pagina).toContain('<option value="6" selected="">Subcuenta (6 dígitos)</option>')
    expect(pagina).not.toContain('Cuadra')
  })
})

const resultado = (datos: BalanceComprobacion) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ResultadoBalance balance={datos} agencias={new Map([['001', '001 · Matriz']])} />
    </MemoryRouter>,
  )

describe('ResultadoBalance', () => {
  it('muestra la ecuación, las filas con enlace al mayor y las sumas', () => {
    const pagina = resultado(balance)
    expect(pagina).toContain('Cuadra')
    expect(pagina).toContain('Todas las agencias')
    expect(pagina).toContain('Patrimonio')
    expect(pagina).toContain('href="/contabilidad/mayor?cuenta=110105&amp;desde=2026-12-01&amp;hasta=2026-12-02"')
    expect(pagina).toContain('Sumas')
    expect(pagina).not.toContain('difieren')
  })

  it('si no cuadra dice cuánto falta en cada lado', () => {
    const pagina = resultado({ ...balance, idAgencia: '001', totales: { ...balance.totales, creditos: 490, activo: 510, cuadra: false } })
    expect(pagina).toContain('No cuadra')
    expect(pagina).toContain('001 · Matriz')
    expect(pagina).toMatch(/difieren en \$?\s?10/)
    expect(pagina).toContain('Activo − (Pasivo + Patrimonio + Resultado)')
  })

  it('sin cuentas lo dice', () => {
    expect(resultado({ ...balance, cuentas: [] })).toContain('No hay saldos ni movimientos contabilizados hasta esta fecha.')
  })
})
