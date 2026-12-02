import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import type { MayorCuenta } from '@/features/contabilidad/api/libros.contract'
import { ResultadoMayor } from '@/features/contabilidad/components/ResultadoMayor'
import { LibroMayorPage } from '@/features/contabilidad/pages/LibroMayorPage'

const cuenta = (codigoCuenta: string, nombreCuenta: string, idCuentaContable: number) =>
  ({ idCuentaContable, codigoCuenta, nombreCuenta, naturaleza: 'DEUDORA', idCuentaSuperior: null, esImputable: true, saldo: 0, estado: 'Activo' }) as unknown as CuentaContable

const mayor: MayorCuenta = {
  idCuentaContable: 7,
  codigoCuenta: '1101',
  nombreCuenta: 'Caja',
  naturaleza: 'DEUDORA',
  esGrupo: true,
  fechaDesde: '2026-12-01',
  fechaHasta: '2026-12-02',
  idAgencia: null,
  saldoInicial: 100,
  totalDebito: 50,
  totalCredito: 20,
  saldoFinal: 130,
  page: 1,
  pageSize: 50,
  total: 2,
  movimientos: [
    { fechaAsiento: '2026-12-01', idAsientoContable: 1, numeroAsiento: '20261201-001-000001', concepto: 'Depósito', codigoCuenta: '110105', tipoMovimiento: 'DEBITO', monto: 50, saldoAcumulado: 150, idAgencia: '001' },
    { fechaAsiento: '2026-12-02', idAsientoContable: 2, numeroAsiento: '20261202-001-000001', concepto: 'Retiro', codigoCuenta: '110105', tipoMovimiento: 'CREDITO', monto: 20, saldoAcumulado: 130, idAgencia: '001' },
  ],
}

const estado = vi.hoisted(() => ({
  mayor: {} as Record<string, unknown>,
}))

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { idAgencia: '001', alcanceGlobal: true, accesoTodasAgencias: true } }) }))
vi.mock('@/features/contabilidad/hooks/useLibros', () => ({ useMayorCuenta: () => estado.mayor }))
vi.mock('@/features/contabilidad/hooks/usePlanCuentas', () => ({
  usePlanCuentas: () => ({ isPending: false, isError: false, data: [cuenta('1101', 'Caja', 7), cuenta('110105', 'Efectivo', 8)] }),
}))
vi.mock('@/features/contabilidad/hooks/useAsientos', () => ({ useAsiento: () => ({ isPending: true }) }))
vi.mock('@/features/catalogos', () => ({
  useAgencias: () => ({ data: [{ idAgencia: '001', nombre: 'Matriz' }], isLoading: false, isError: false }),
}))
vi.mock('@/shared/ui', async () => ({
  FechaInput: (await import('@/shared/ui/fecha-input')).FechaInput,
  Button: ({ children, asChild, ...props }: ComponentProps<'button'> & { asChild?: boolean }) => (asChild ? children : <button {...props}>{children}</button>),
  Badge: ({ children }: ComponentProps<'span'>) => <span>{children}</span>,
  Input: (props: ComponentProps<'input'>) => <input {...props} />,
  Label: ({ children }: ComponentProps<'label'>) => <label>{children}</label>,
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: ({ texto }: { texto: string }) => <div>{texto}</div>,
  Dialog: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogContent: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogHeader: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogTitle: ({ children }: ComponentProps<'h2'>) => <h2>{children}</h2>,
  DialogDescription: ({ children }: ComponentProps<'p'>) => <p>{children}</p>,
  Paginacion: ({ resumen }: { resumen: string }) => <p>{resumen}</p>,
}))

const html = (ruta = '/contabilidad/mayor') => renderToStaticMarkup(<MemoryRouter initialEntries={[ruta]}><LibroMayorPage /></MemoryRouter>)

beforeEach(() => {
  estado.mayor = { isPending: true, isError: false, isFetching: false }
})

describe('LibroMayorPage', () => {
  it('antes de consultar muestra solo el formulario con el mes en curso', () => {
    const pagina = html()
    expect(pagina).toContain('Libro mayor')
    expect(pagina).toContain('Consultar')
    expect(pagina).not.toContain('Saldo inicial')
  })

  it('trae la cuenta que llega desde el plan de cuentas', () => {
    expect(html('/contabilidad/mayor?cuenta=110105')).toContain('value="110105 · Efectivo"')
  })
})

const resultado = (datos: MayorCuenta) =>
  renderToStaticMarkup(
    <ResultadoMayor mayor={datos} page={1} ocupado={false} agencias={new Map([['001', '001 · Matriz']])} onCambiarPagina={() => {}} onVerAsiento={() => {}} />,
  )

describe('ResultadoMayor', () => {
  it('muestra los saldos y las líneas con su saldo acumulado; en un grupo, la subcuenta', () => {
    const pagina = resultado(mayor)
    expect(pagina).toContain('1101 · Caja')
    expect(pagina).toContain('Incluye sus subcuentas')
    expect(pagina).toContain('Saldo inicial')
    expect(pagina).toContain('Ver el asiento 20261201-001-000001')
    expect(pagina).toContain('110105')
    expect(pagina).toContain('001 · Matriz')
    expect(pagina).toContain('Página 1 de 1 · 2 movimientos')
  })

  it('sin movimientos en el rango lo dice y conserva los saldos', () => {
    const pagina = resultado({ ...mayor, total: 0, movimientos: [] })
    expect(pagina).toContain('No hay movimientos contabilizados en este rango.')
    expect(pagina).toContain('Saldo final')
    expect(pagina).not.toContain('Movimientos del libro mayor')
  })

  it('en una cuenta de movimiento no repite la columna de la cuenta', () => {
    expect(resultado({ ...mayor, esGrupo: false })).not.toContain('>Cuenta</th>')
  })
})
