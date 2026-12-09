import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import type { Message, MessageValues } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import { condicionesConsulta } from '@/features/organizacion/lib/productos-consulta'

import { DetalleProductoPage } from '@/features/organizacion/pages/DetalleProductoPage'
import { ProductosPage } from '@/features/organizacion/pages/ProductosPage'
import type { ProductoAdmin } from '@/features/organizacion/api/productos.contract'

const estado = vi.hoisted(() => ({ language: 'es' as Language, roles: ['ADMIN'] as string[], permisos: ['productosEditar', 'productosExportar'], data: [] as unknown[], grupo: null as string | null }))
const GRUPOS = vi.hoisted(() => [
  { idGrupoProducto: 1, codigo: 'CTA', nombre: 'Cuentas', naturaleza: 'Cuenta', descripcion: 'Cuentas de ahorro y corrientes.', orden: 10, estado: 'A' },
  { idGrupoProducto: 2, codigo: 'TAR', nombre: 'Tarjetas', naturaleza: 'Tarjeta', descripcion: null, orden: 20, estado: 'A' },
  { idGrupoProducto: 3, codigo: 'CRE', nombre: 'Créditos', naturaleza: 'Credito', descripcion: null, orden: 30, estado: 'A' },
  { idGrupoProducto: 4, codigo: 'INV', nombre: 'Inversiones', naturaleza: 'Inversion', descripcion: null, orden: 40, estado: 'A' },
])
vi.mock('@/shared/i18n/use-translate', async () => {
  const { isMessage, translate } = await import('@/shared/i18n/catalog')
  return {
    useLanguage: () => estado.language,
    useTranslate: () => (source: Message, values?: MessageValues) => translate(estado.language, source, values),
    useTranslateKnown: () => (source: string) => isMessage(source) ? translate(estado.language, source) : source,
  }
})
vi.mock('@/features/auth', async () => {
  const { hasPermission, PERMISOS } = await import('@/shared/lib')
  return {
    usePuedeFuncion: (_funcion: string, anterior: boolean) => anterior,
    hasPermission,
    PERMISOS,
    usePermisos: () => (estado.roles.includes('ADMIN') ? estado.permisos : []),
  }
})
vi.mock('react-router', () => ({
  Link: ({ children, to, ...props }: ComponentProps<'a'> & { to: string }) => <a href={to} {...props}>{children}</a>,
  useParams: () => ({ idProducto: '1' }),
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(estado.grupo ? { grupo: estado.grupo } : {}), vi.fn()],
}))
vi.mock('@/features/catalogos', () => ({ CatalogoProducto: () => null }))
vi.mock('@/features/organizacion/components/CatalogosGrupo', () => ({
  CatalogosGrupo: ({ grupo }: { grupo: { naturaleza: string } }) => (
    <div data-catalogos={grupo.naturaleza}>{grupo.naturaleza === 'Credito' ? 'Recargos' : 'Comisiones y recargos'}</div>
  ),
}))
vi.mock('@/features/organizacion/hooks/useProductosAdmin', () => ({
  useTiposProducto: () => ({ data: [] }),
  useGruposProducto: () => ({ data: GRUPOS, isPending: false, isError: false, error: null }),
  useProductosAdmin: () => ({ data: estado.data, isPending: false, isError: false, error: null }),
  useProductoAdmin: () => ({ data: estado.data[0], isPending: false, isError: false, error: null }),
  useActualizarProducto: () => ({ isPending: false, mutate: vi.fn() }),
  useActualizarSubProducto: () => ({ isPending: false, mutate: vi.fn() }),
  useEliminarProducto: () => ({ isPending: false, mutate: vi.fn() }),
}))
vi.mock('@/features/auditoria', () => ({ PestanaHistorial: () => null }))
vi.mock('@/features/organizacion/components/ProductoFormDialog', () => ({ ProductoFormDialog: () => null }))
vi.mock('@/features/organizacion/components/SubProductoFormDialog', () => ({ SubProductoFormDialog: () => null }))
vi.mock('@/features/organizacion/components/ParametrosSubProductoDialog', () => ({
  ParametrosSubProductoDialog: () => null,
  VinculosProductoDialog: () => null,
}))
vi.mock('@/shared/ui', () => ({
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Badge: ({ children }: ComponentProps<'span'>) => <span>{children}</span>,
  Input: (props: ComponentProps<'input'>) => <input {...props} />,
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: ({ texto }: { texto: string }) => <div>{texto}</div>,
  Dialog: () => null,
  DialogContent: () => null,
  DialogDescription: () => null,
  DialogHeader: () => null,
  DialogTitle: () => null,
}))

const AHORRO: ProductoAdmin = {
  idProducto: 1,
  codigoProducto: 'AHO001',
  nombreProducto: 'Ahorro a la vista',
  descripcion: 'Cuenta de ahorro con retiros libres',
  tipoProducto: 'Cuenta',
  tipoCuenta: 'Ahorro',
  montoAperturaMinimo: 20,
  idTipoCredito: null,
  nombreTipoCredito: null,
  idRed: null,
  nombreRed: null,
  permiteOperacionesPresenciales: true,
  estado: 'A',
  idGrupoProducto: 1,
  codigoGrupo: 'CTA',
  nombreGrupo: 'Cuentas',
  subproductos: [
    { idSubProducto: 1, idProducto: 1, codigoSubProducto: 'AHO001-PN', nombreSubProducto: 'Persona natural', estado: 'A', fechaRegistro: '2026-11-15T10:00:00', tipoTarjeta: null },
  ],
}

const CONSUMO: ProductoAdmin = {
  ...AHORRO,
  idProducto: 2,
  codigoProducto: 'CRE001',
  nombreProducto: 'Crédito de consumo',
  descripcion: null,
  tipoProducto: 'Credito',
  tipoCuenta: null,
  montoAperturaMinimo: null,
  idTipoCredito: 1,
  nombreTipoCredito: 'Consumo',
  segmentoCredito: 'CONSUMO',
  idGrupoProducto: 3,
  codigoGrupo: 'CRE',
  nombreGrupo: 'Créditos',
  subproductos: [
    { idSubProducto: 5, idProducto: 2, codigoSubProducto: 'CRE001-01', nombreSubProducto: 'Consumo hasta 10000', estado: 'A', fechaRegistro: '2026-11-15T10:00:00', tipoTarjeta: null },
  ],
}

beforeEach(() => {
  estado.language = 'es'
  estado.roles = ['ADMIN']
  estado.permisos = ['productosEditar', 'productosExportar', 'productosEstado']
  estado.data = [AHORRO]
  estado.grupo = null
})
const lista = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ProductosPage /></QueryClientProvider>)
const detalle = () => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}><DetalleProductoPage /></QueryClientProvider>,
)

describe('ProductosPage (listado)', () => {
  it('una pestaña por producto; la primera abierta lista sus subproductos con enlace a su página', () => {
    estado.data = [AHORRO, CONSUMO]
    const salida = lista()
    expect(salida).toContain('role="tablist"')
    expect(salida.indexOf('Cuentas')).toBeLessThan(salida.indexOf('Tarjetas'))
    expect(salida.indexOf('Créditos')).toBeLessThan(salida.indexOf('Inversiones'))
    expect(salida).toMatch(/aria-selected="true"[^>]*>Cuentas</)
    expect(salida).toContain('href="/productos/1"')
    expect(salida).not.toContain('href="/productos/2"')
    expect(salida).toContain('AHO001-PN')
    expect(salida).toContain('Comisiones y recargos')
  })

  it('la pestaña de la URL se abre; en créditos solo hay recargos', () => {
    estado.data = [AHORRO, CONSUMO]
    estado.grupo = 'CRE'
    const salida = lista()
    expect(salida).toMatch(/aria-selected="true"[^>]*>Créditos</)
    expect(salida).toContain('href="/productos/2"')
    expect(salida).not.toContain('href="/productos/1"')
    expect(salida).toContain('Recargos')
    expect(salida).not.toContain('Comisiones y recargos')
  })

  it('un producto sin subproductos lo dice', () => {
    estado.grupo = 'INV'
    expect(lista()).toContain('Inversiones todavía no tiene subproductos')
  })

  it('ADMIN crea subproductos y tipos de productos; ASESOR solo consulta', () => {
    expect(lista()).toContain('Nuevo subproducto')
    expect(lista()).toContain('Tipos de productos')
    estado.roles = ['ASESOR']
    expect(lista()).toContain('Solo consulta')
    expect(lista()).not.toContain('Nuevo subproducto')
    expect(lista()).not.toContain('Tipos de productos</button>')
  })

  it('en inglés traduce la consulta y conserva nombres, códigos y valores de filtros', () => {
    estado.language = 'en'
    const salida = lista()
    expect(salida).toContain('Products</h1>')
    expect(salida).toContain('New subproduct')
    expect(salida).toContain('aria-label="Open Ahorro a la vista"')
    expect(salida).toContain('Savings account · minimum opening amount $20.00')
    expect(salida).toContain('1 commercial model')
    expect(salida).toContain('value="Borrador">Draft</option>')
    expect(salida).toContain('AHO001-PN')
    expect(salida).toContain('Persona natural')
    estado.roles = ['ASESOR']
    expect(lista()).toContain('Read only')
    expect(lista()).not.toContain('New subproduct')
    expect(lista()).not.toContain('Product types</button>')
  })

  it('en inglés localiza el vacío y el contador cero', () => {
    estado.language = 'en'
    estado.grupo = 'INV'
    expect(lista()).toContain('Inversiones has no subproducts yet.')
    estado.grupo = null
    estado.data = [{ ...AHORRO, subproductos: [] }]
    expect(lista()).toContain('No commercial models yet.')
    expect(lista()).toContain('0 commercial models')
  })

  it('en la app solo se habla de clientes, nunca de socios', () => {
    expect(lista().toLowerCase()).not.toContain('socio')
  })
})

describe('DetalleProductoPage', () => {
  it('muestra la descripción, los modelos y vuelve a la pestaña de su producto', () => {
    const salida = detalle()
    expect(salida).toContain('Cuenta de ahorro con retiros libres')
    expect(salida).toContain('AHO001-PN')
    expect(salida).toContain('href="/productos?grupo=CTA"')
    expect(salida).toContain('Productos · Cuentas')
    expect(salida).toContain('data-catalogos="Cuenta"')
  })

  it('ADMIN edita, cambia estado y agrega subproductos', () => {
    const salida = detalle()
    expect(salida).toContain('Editar')
    expect(salida).toContain('Suspender</button>')
    expect(salida).toContain('Retirar</button>')
    expect(salida).toContain('Modelo comercial</button>')
  })

  it('todos los subproductos se parametrizan, con la ayuda de su tipo', () => {
    expect(detalle()).toContain('aria-label="Parámetros de AHO001-PN"')
    expect(detalle()).toContain('cupos por canal')
    estado.data = [CONSUMO]
    expect(detalle()).toContain('aria-label="Parámetros de CRE001-01"')
    expect(detalle()).toContain('tablas de amortización')
    expect(detalle()).toContain('Tasas y cargos')
  })

  it('ASESOR consulta los parámetros pero no cambia nada', () => {
    estado.roles = ['ASESOR']
    estado.data = [CONSUMO]
    const salida = detalle()
    expect(salida).toContain('Solo consulta')
    expect(salida).toContain('aria-label="Parámetros de CRE001-01"')
    expect(salida).not.toContain('Editar')
    expect(salida).not.toContain('Suspender</button>')
    expect(salida).toContain('Historial de estado')
    expect(salida).not.toContain('Modelo comercial</button>')
  })
})


it('sin productos:editar no ofrece escrituras aunque el rol sea ADMIN', () => {
  estado.permisos = ['productosExportar']
  expect(lista()).not.toContain('Nuevo subproducto')
  expect(detalle()).not.toContain('Editar')
})
it('consultar no pide permiso: sin ninguno, la lista se muestra', () => {
  estado.permisos = []
  expect(lista()).not.toContain('No tienes permiso')
})
it('el producto activo muestra el editor deshabilitado', () => {
  estado.data = [{ ...AHORRO, estadoCatalogo: 'Activo' }]
  expect(detalle()).toMatch(/<button[^>]*disabled[^>]*>[\s\S]*?Editar/)
})

describe('condiciones de consulta por naturaleza', () => {
  it('conserva datos del segmento y de la red al traducir las etiquetas', () => {
    expect(condicionesConsulta({ ...CONSUMO, nombreSegmento: 'Consumo QA' }, 'en'))
      .toBe('Loan · CONSUMO – Consumo QA')
    expect(condicionesConsulta({ ...AHORRO, tipoProducto: 'Tarjeta', tipoTarjeta: 'Debito', nombreRed: 'Red QA' }, 'en'))
      .toBe('Debit card Red QA')
    expect(condicionesConsulta({ ...AHORRO, tipoProducto: 'Tarjeta', tipoTarjeta: 'Credito', nombreRed: 'Red QA' }, 'en'))
      .toBe('Credit card Red QA')
    expect(condicionesConsulta({ ...AHORRO, tipoProducto: 'Inversion' }, 'en')).toBe('Term deposit')
  })

  it.each([
    ['Ahorro', 'Savings account'], ['Corriente', 'Current account'],
    ['CERTIFICADO_APORTACION', 'Membership share certificate'], [null, 'Account'],
  ] as const)('muestra el tipo de cuenta %s en inglés', (tipoCuenta, expected) => {
    expect(condicionesConsulta({ ...AHORRO, tipoCuenta }, 'en')).toBe(`${expected} · minimum opening amount $20.00`)
  })
})
