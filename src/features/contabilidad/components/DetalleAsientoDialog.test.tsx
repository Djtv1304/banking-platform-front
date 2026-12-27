import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import type { Asiento } from '@/features/contabilidad/api/asientos.contract'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { DetalleAsientoDialog } from '@/features/contabilidad/components/DetalleAsientoDialog'
import { MENSAJE_ASIENTOS_NO_DISPONIBLE } from '@/features/contabilidad/lib/asientos'

const linea = (id: number, idCuenta: number, codigo: string, tipo: 'DEBITO' | 'CREDITO', monto: number) => ({
  idMovimientoContable: id,
  idCuentaContable: idCuenta,
  codigoCuenta: codigo,
  tipoMovimiento: tipo,
  monto,
  idTransaccion: id === 1 ? 77 : null,
  idAgencia: '001',
})

const ASIENTO: Asiento = {
  idAsientoContable: 3,
  numeroAsiento: 'AS-000003',
  fechaAsiento: '2026-11-16',
  idTipoAsiento: 1,
  origen: 'CAJA',
  concepto: 'Depósito en ventanilla',
  totalDebito: 100,
  totalCredito: 100,
  estado: 'CONTABILIZADO',
  idAsientoReversion: null,
  idAgencia: '001',
  detalle: [linea(1, 10, '110105', 'DEBITO', 100), linea(2, 20, '210135', 'CREDITO', 100)],
}

const estado = vi.hoisted(() => ({
  asiento: {} as Record<string, unknown>,
  /** Respuesta de `useAsiento` por id cuando no es el asiento abierto (p. ej. el original de un reverso) */
  porId: {} as Record<number, Record<string, unknown>>,
  plan: {} as Record<string, unknown>,
  roles: ['CONTADOR'] as string[],
}))

vi.mock('@/features/auth', () => ({
  hasAnyRole: (roles: string[], permitidos: readonly string[]) => roles.some((rol) => permitidos.includes(rol)),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: { roles: estado.roles } }),
}))

vi.mock('@/features/contabilidad/hooks/useAsientos', () => ({
  useAsiento: (id: number) => estado.porId[id] ?? estado.asiento,
}))
vi.mock('@/features/contabilidad/components/AccionesAsiento', () => ({ AccionesAsiento: () => null }))
vi.mock('@/features/contabilidad/hooks/usePlanCuentas', () => ({ usePlanCuentas: () => estado.plan }))
vi.mock('@/shared/ui', () => ({
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Badge: ({ children }: ComponentProps<'span'>) => <span>{children}</span>,
  Aviso: ({ children }: ComponentProps<'div'>) => <div role="alert">{children}</div>,
  Cargando: ({ texto }: { texto: string }) => <div>{texto}</div>,
  Dialog: ({ children, open }: ComponentProps<'div'> & { open: boolean }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogHeader: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogTitle: ({ children }: ComponentProps<'h2'>) => <h2>{children}</h2>,
  DialogDescription: ({ children }: ComponentProps<'p'>) => <p>{children}</p>,
}))

const cuenta = (id: number, codigo: string, nombre: string, esImputable = true): CuentaContable => ({
  idCuentaContable: id,
  codigoCuenta: codigo,
  nombreCuenta: nombre,
  naturaleza: 'DEUDORA',
  tipoCuenta: 'ACTIVO',
  idCuentaSuperior: null,
  esImputable,
  saldo: 0,
  estado: 'Activo',
})

const html = (idAsiento: number | null = 3) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <DetalleAsientoDialog idAsiento={idAsiento} agencias={new Map([['001', '001 · Matriz']])} onCerrar={vi.fn()} onAbrir={vi.fn()} />
    </MemoryRouter>,
  )

beforeEach(() => {
  estado.roles = ['CONTADOR']
  estado.asiento = { isPending: false, isError: false, data: ASIENTO }
  estado.porId = {}
  estado.plan = { data: [cuenta(10, '110105', 'Caja general'), cuenta(20, '210135', 'Depósitos a la vista')] }
})

describe('DetalleAsientoDialog', () => {
  it('no pinta nada si no hay un asiento abierto', () => {
    expect(html(null)).toBe('')
  })

  it('muestra la cabecera y las líneas con el nombre de la cuenta, en columnas de débito y crédito', () => {
    const salida = html()
    expect(salida).toContain('AS-000003')
    expect(salida).toContain('16/11/2026')
    expect(salida).toContain('001 · Matriz')
    expect(salida).toContain('110105 · Caja general')
    expect(salida).toContain('210135 · Depósitos a la vista')
    expect(salida).toContain('Transacción n.º 77')
    expect(salida).toContain('scope="col"')
    expect(salida).toContain('Totales')
    expect(salida).not.toContain('no cuadra')
  })

  it('enlaza la línea con la transacción que la originó', () => {
    expect(html()).toMatch(/href="\/transacciones\?transaccion=77"[^>]*>Transacción n\.º 77<\/a>/)
  })

  it('sin permiso para consultar transacciones deja el número sin enlace', () => {
    estado.roles = ['ASESOR']
    const salida = html()
    expect(salida).toContain('Transacción n.º 77')
    expect(salida).not.toContain('href="/transacciones')
  })

  it('un asiento manual aprobado muestra quién lo registró y aprobó, su documento y la glosa (#456)', () => {
    estado.asiento = {
      isPending: false,
      isError: false,
      data: {
        ...ASIENTO,
        origen: 'MANUAL',
        detalle: [{ ...linea(1, 10, '110105', 'DEBITO', 100), glosa: 'Intereses de noviembre' }, linea(2, 20, '210135', 'CREDITO', 100)],
        idUsuarioRegistro: 4,
        nombreUsuarioRegistro: 'Ana Pérez',
        fechaHoraRegistro: '2026-12-15T09:15:00',
        idUsuarioAprobacion: 9,
        nombreUsuarioAprobacion: null,
        fechaHoraAprobacion: '2026-12-15T11:40:30',
        documentoSoporte: { tipo: 'Factura', numero: '001-001-000012345' },
      },
    }
    const salida = html()
    expect(salida).toContain('Registró')
    expect(salida).toContain('Ana Pérez')
    expect(salida).toContain('15/12/2026 09:15')
    expect(salida).toContain('Aprobó')
    expect(salida).toContain('Usuario n.º 9')
    expect(salida).toContain('15/12/2026 11:40')
    expect(salida).toContain('Factura 001-001-000012345')
    expect(salida).toContain('Intereses de noviembre')
  })

  it('sin aprobación ni documento no muestra esos datos vacíos', () => {
    estado.asiento = {
      isPending: false,
      isError: false,
      data: { ...ASIENTO, idUsuarioRegistro: 4, nombreUsuarioRegistro: 'Ana Pérez', fechaHoraRegistro: '2026-12-15T09:15:00', idUsuarioAprobacion: null },
    }
    const salida = html()
    expect(salida).toContain('Registró')
    expect(salida).not.toContain('Aprobó')
    expect(salida).not.toContain('Documento de soporte')
  })

  it('si el plan de cuentas no está disponible muestra solo el código', () => {
    estado.plan = { data: undefined, isError: true }
    const salida = html()
    expect(salida).toContain('110105')
    expect(salida).not.toContain('Caja general')
  })

  it('avisa si los débitos y los créditos no son iguales', () => {
    estado.asiento = {
      isPending: false,
      isError: false,
      data: { ...ASIENTO, detalle: [linea(1, 10, '110105', 'DEBITO', 100), linea(2, 20, '210135', 'CREDITO', 90)] },
    }
    const salida = html()
    expect(salida).toContain('Este asiento no cuadra')
    expect(salida).toContain('no son iguales')
  })

  const abrir = (data: Asiento) => {
    estado.asiento = { isPending: false, isError: false, data }
  }

  it('un asiento anulado avisa que no afecta los saldos', () => {
    abrir({ ...ASIENTO, estado: 'ANULADO' })
    const salida = html()
    expect(salida).toContain('Anulado')
    expect(salida).toContain('Asiento anulado: no afecta los saldos del plan de cuentas.')
    expect(salida).not.toContain('fue reversado')
  })

  it('un asiento reversado avisa que su reverso lo deja sin efecto y no se toma por reverso', () => {
    abrir({ ...ASIENTO, estado: 'REVERSADO', idAsientoReversion: null })
    const salida = html()
    expect(salida).toContain('Este asiento fue reversado; su reverso lo deja sin efecto.')
    expect(salida).not.toContain('Reverso del asiento')
    expect(salida).not.toContain('Asiento anulado')
  })

  it('un reverso nombra el asiento original y ofrece abrirlo', () => {
    abrir({ ...ASIENTO, idAsientoContable: 4, numeroAsiento: 'AS-000004', idAsientoReversion: 301 })
    estado.porId = { 301: { isPending: false, isError: false, data: { ...ASIENTO, idAsientoContable: 301, numeroAsiento: '20260720-001-000003' } } }
    const salida = html(4)
    expect(salida).toContain('Reverso del asiento 20260720-001-000003')
    expect(salida).toContain('Ver el asiento original')
    expect(salida).not.toContain('fue reversado')
  })

  it('mientras carga el original del reverso muestra su id', () => {
    abrir({ ...ASIENTO, idAsientoReversion: 301 })
    estado.porId = { 301: { isPending: true, isError: false, data: undefined } }
    expect(html()).toContain('Reverso del asiento n.º 301')
  })

  it('marca las líneas en cuentas de grupo y avisa arriba; sin plan o sin cuentas de grupo no marca nada', () => {
    estado.plan = { data: [cuenta(10, '110105', 'Caja general'), cuenta(20, '210135', 'Depósitos a la vista', false)] }
    const salida = html()
    expect(salida).toContain('Hay líneas en cuentas de grupo.')
    expect(salida.match(/Cuenta de grupo<span class="sr-only">/g)).toHaveLength(1)
    expect(salida).toContain('Cuenta de grupo: según el catálogo de la SEPS no debería recibir movimientos.')

    estado.plan = { data: [cuenta(10, '110105', 'Caja general'), cuenta(20, '210135', 'Depósitos a la vista')] }
    expect(html()).not.toContain('Cuenta de grupo')

    estado.plan = { data: undefined, isError: true }
    expect(html()).not.toContain('Cuenta de grupo')
    estado.plan = { data: [cuenta(99, '999999', 'Otra', false)] }
    expect(html()).not.toContain('Cuenta de grupo')
  })

  it('muestra los estados de carga, sin líneas y error', () => {
    estado.asiento = { isPending: true, isError: false, data: undefined }
    expect(html()).toContain('Cargando el asiento')
    estado.asiento = { isPending: false, isError: false, data: { ...ASIENTO, detalle: [] } }
    expect(html()).toContain('no tiene líneas registradas')
    estado.asiento = {
      isPending: false,
      isError: true,
      data: undefined,
      error: new ApiError('Not Found', 404, 'HTTP_404'),
      refetch: vi.fn(),
    }
    const salida = html()
    expect(salida).toContain(MENSAJE_ASIENTOS_NO_DISPONIBLE)
    expect(salida).toContain('Reintentar')
  })
})
