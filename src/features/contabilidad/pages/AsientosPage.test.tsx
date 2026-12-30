import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import type { Asiento } from '@/features/contabilidad/api/asientos.contract'
import { MENSAJE_ASIENTOS_NO_DISPONIBLE } from '@/features/contabilidad/lib/asientos'
import { rangoMesActual } from '@/features/contabilidad/lib/libros'
import { AsientosPage } from '@/features/contabilidad/pages/AsientosPage'

const asiento = (id: number, extra: Partial<Asiento> = {}): Asiento => ({
  idAsientoContable: id,
  numeroAsiento: `AS-00000${id}`,
  fechaAsiento: '2026-11-16',
  idTipoAsiento: 1,
  origen: 'CAJA',
  concepto: `Depósito ${id}`,
  totalDebito: 1250.5,
  totalCredito: 1250.5,
  estado: 'CONTABILIZADO',
  idAsientoReversion: null,
  idAgencia: '001',
  detalle: [],
  ...extra,
})

const estado = vi.hoisted(() => ({
  asientos: {} as Record<string, unknown>,
  contexto: { idAgencia: "001", alcanceGlobal: false, accesoTodasAgencias: false },
  puedeRegistrar: false,
  plan: { data: [{ idCuentaContable: 42, codigoCuenta: '110105', nombreCuenta: 'Efectivo', esImputable: true }], isError: false } as Record<string, unknown>,
  params: {} as Record<string, string>,
  permisos: ['organizacionExportar'] as string[],
}))

vi.mock('@/features/auth', () => ({
  hasAnyRole: () => false,
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: {
    idUsuario: 'qa', idAgencia: estado.contexto.idAgencia, idOrganizacion: null, roles: [],
    permisos: estado.permisos.includes('organizacionExportar') ? ['org-exportar'] : [],
  } }),
  usePuedeFuncion: () => estado.puedeRegistrar,
  usePermisos: () => estado.permisos,
}))

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({ data: queryKey[0] === 'seguimiento-exportaciones' ? [] : estado.contexto }),
  useMutation: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
}))

vi.mock('@/features/contabilidad/hooks/useAsientos', () => ({ useAsientos: (params: Record<string, string>) => { estado.params = params; return estado.asientos }, useAsiento: () => ({ isPending: true }) }))
vi.mock('@/features/contabilidad/hooks/usePlanCuentas', () => ({ usePlanCuentas: () => estado.plan }))
vi.mock('@/features/catalogos', () => ({
  useAgencias: () => ({
    data: [{ idAgencia: '001', codigo: '001', nombre: 'Matriz', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A' }],
    isLoading: false,
    isError: false,
  }),
}))

vi.mock('@/shared/ui', async () => ({
  FechaInput: (await import('@/shared/ui/fecha-input')).FechaInput,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Badge: ({ children }: ComponentProps<'span'>) => <span>{children}</span>,
  Input: (props: ComponentProps<'input'>) => <input {...props} />,
  MontoInput: (await import('@/shared/ui/monto-input')).MontoInput,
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

const html = () => renderToStaticMarkup(<MemoryRouter><AsientosPage /></MemoryRouter>)

const pagina = (items: Asiento[], total = items.length) => ({
  isPending: false,
  isError: false,
  isFetching: false,
  data: { items, page: 1, pageSize: 20, total, totalDebitoPeriodo: 3751.5, totalCreditoPeriodo: 3751.5 },
})

beforeEach(() => {
  estado.permisos = ['organizacionExportar']
  estado.contexto = { idAgencia: "001", alcanceGlobal: false, accesoTodasAgencias: false }
  estado.asientos = pagina([asiento(1), asiento(2, { estado: 'REVERSADO' }), asiento(3, { idAsientoReversion: 2 }), asiento(4, { estado: 'ANULADO' })])
})

describe('AsientosPage', () => {
  it('consulta desde el primer momento con el rango del mes, que el backend exige', () => {
    const salida = html()
    const { fechaDesde, fechaHasta } = rangoMesActual()
    expect(estado.params).toMatchObject({ fechaDesde, fechaHasta, idAgencia: '001' })
    expect(estado.params).not.toHaveProperty('fecha')
    expect(salida).toContain('id="desde-asientos"')
    expect(salida).toContain('id="hasta-asientos"')
  })

  it('exporta el diario en CSV y PDF y avisa que sólo van los contabilizados y reversados (#455)', () => {
    const salida = html()
    expect(salida).toMatch(/<button[^>]*>.*Exportar CSV<\/button>/)
    expect(salida).toMatch(/<button[^>]*>.*Exportar PDF<\/button>/)
    expect(salida).not.toMatch(/<button[^>]*disabled=""[^>]*>.*Exportar CSV/)
    expect(salida).toContain('sólo los asientos contabilizados y reversados')
  })

  it('sin org-exportar los botones quedan deshabilitados y dicen qué pedir', () => {
    estado.permisos = []
    const salida = html()
    expect(salida).toMatch(/<button[^>]*disabled=""[^>]*>.*Exportar CSV/)
    expect(salida).toContain('necesita el permiso org-exportar')
  })

  it('ofrece día, mes español y año sin depender del formato del navegador', () => {
    const salida = html()
    expect(salida).toContain('Día/mes/año')
    expect(salida).toContain('11 · Noviembre')
    expect(salida).not.toContain('type="date"')
  })
  it('pinta la tabla con montos, agencia y estado, y marca el asiento de reverso', () => {
    const salida = html()
    expect(salida).toContain('aria-label="Asientos contables"')
    expect(salida).toContain('AS-000001')
    expect(salida).toContain('Depósito 2')
    expect(salida).toContain('001 · Matriz')
    expect(salida).toContain('1.250,50')
    expect(salida).toContain('Contabilizado')
    expect(salida).toContain('Reversado')
    expect(salida).toContain('Anulado')
    // Solo el asiento de reverso (id 3) se marca; el reversado (id 2) no
    expect(salida.match(/Reverso de otro asiento/g)).toHaveLength(1)
    expect(salida).toContain('Página 1 de 1 · 4 asientos')
  })

  it('muestra los totales de todo el periodo y qué asientos cuentan', () => {
    const salida = html()
    expect(salida).toContain('3.751,50')
    expect(salida).toContain('Sin los asientos anulados; incluye borradores y pendientes de aprobación.')
  })

  it('ofrece filtrar por cuenta, número y monto', () => {
    const salida = html()
    expect(salida).toContain('value="110105 · Efectivo"')
    for (const id of ['cuenta-asiento', 'numero-asiento', 'monto-min-asiento', 'monto-max-asiento']) expect(salida).toContain(`id="${id}"`)
  })

  it('sin el plan de cuentas solo se desactiva ese filtro', () => {
    const plan = estado.plan
    estado.plan = { data: undefined, isError: true }
    const salida = html()
    estado.plan = plan
    expect(salida).toContain('No pudimos cargar el plan de cuentas.')
    expect(salida).toContain('AS-000001')
  })

  it('cada número de asiento abre su detalle', () => {
    expect(html()).toContain('aria-label="Ver el asiento AS-000001"')
  })

  it('las columnas tienen scope y la fecha viene ordenada de más reciente a más antigua', () => {
    const salida = html()
    expect(salida).toContain('scope="col"')
    expect(salida).toMatch(/aria-sort="descending"[^>]*>.*Fecha/)
  })

  it('muestra los estados de carga y vacío', () => {
    estado.asientos = { isPending: true, isError: false, isFetching: true, data: undefined }
    expect(html()).toContain('Consultando los asientos')
    estado.asientos = pagina([])
    expect(html()).toContain('No hay asientos con esos filtros')
  })

  it('un endpoint sin desplegar se explica sin romper la pantalla', () => {
    estado.asientos = {
      isPending: false,
      isError: true,
      isFetching: false,
      data: undefined,
      error: new ApiError('Not Found', 404, 'HTTP_404'),
      refetch: vi.fn(),
    }
    const salida = html()
    expect(salida).toContain(MENSAJE_ASIENTOS_NO_DISPONIBLE)
    expect(salida).toContain('Reintentar')
    expect(salida).toContain('aria-label="Filtros de asientos"')
  })

  it('un error cualquiera muestra su mensaje y el botón de reintentar', () => {
    estado.asientos = {
      isPending: false,
      isError: true,
      isFetching: false,
      data: undefined,
      error: new ApiError('No pudimos conectarnos con el servidor.', null, 'network_error'),
      refetch: vi.fn(),
    }
    const salida = html()
    expect(salida).toContain('No pudimos conectarnos')
    expect(salida).toContain('Reintentar')
  })
})

it('bloquea la agencia del filtro para un contexto operativo concreto', () => {
  expect(html()).toMatch(/id="agencia-asiento"[^>]*disabled/);
  expect(html()).toContain('Agencia definida por su contexto operativo.')
})

it('permite el filtro de agencias para acceso total', () => {
  estado.contexto = { idAgencia: "", alcanceGlobal: true, accesoTodasAgencias: true }
  expect(html()).not.toMatch(/id="agencia-asiento"[^>]*disabled/);
  expect(html()).toContain('>Todas</option>')
})

describe('registro de asientos manuales (E4-04)', () => {
  it('sin la función contabilidad.asientos.registrar no hay botón y la página es de solo consulta', () => {
    estado.puedeRegistrar = false
    const pagina = html()
    expect(pagina).not.toContain('Nuevo asiento')
    expect(pagina).toContain('Tienes acceso de solo consulta.')
  })

  it('con la función aparece «Nuevo asiento» y apunta al formulario', () => {
    estado.puedeRegistrar = true
    const pagina = html()
    expect(pagina).toContain('href="/contabilidad/asientos/nuevo"')
    expect(pagina).toContain('pasan por aprobación')
    expect(pagina).not.toContain('solo consulta')
    estado.puedeRegistrar = false
  })
})
