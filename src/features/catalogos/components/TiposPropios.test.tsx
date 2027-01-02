import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'

import type { TipoPropio } from '@/features/catalogos/api/tipos-propios.api'
import { FormularioTipo, TiposPropios } from '@/features/catalogos/components/TiposPropios'

const sesion = vi.hoisted(() => ({ idOrganizacion: 'org_a', idUsuario: 'user_a' }))

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (store: { user: typeof sesion }) => unknown) => selector({ user: sesion }),
}))
vi.mock('@/features/catalogos/hooks/useCatalogos', () => ({
  useProductos: () => ({ data: [
    { nombreProducto: 'Ahorros', tipoCuenta: 'Ahorro', subproductos: [{ idSubProducto: 4, nombreSubProducto: 'Programado' }] },
    { nombreProducto: 'Certificados', tipoCuenta: 'CERTIFICADO_APORTACION', subproductos: [{ idSubProducto: 9, nombreSubProducto: 'Estándar' }] },
  ], isPending: false, isError: false }),
}))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const navidad: TipoPropio = { codigo: 'NAVIDAD', nombre: 'Ahorro navideño', tipoBase: 'Deposito', activo: true, version: 2, idCanales: [17], idSubProductos: [4, 9] }
const canales = [
  { idCanal: 17, codigo: 'VEN', nombre: 'Ventanilla', tiposBase: ['Deposito' as const, 'Retiro' as const] },
  { idCanal: 18, codigo: 'ATM', nombre: 'Cajero automático', tiposBase: ['Retiro' as const] },
]

function renderizar(permiso: boolean) {
  const cliente = new QueryClient()
  cliente.setQueryData(['catalogos', 'tipos-propios', 'org_a', 'user_a'], { tipos: [navidad], canalesDisponibles: canales })
  return renderToStaticMarkup(
    <QueryClientProvider client={cliente}><TiposPropios puedeCrear={permiso} puedeEditar={permiso} /></QueryClientProvider>,
  )
}

const formulario = (tipo?: TipoPropio) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}>
    <FormularioTipo tipo={tipo} canales={canales} cuentas={[{ id: 4, nombre: 'Ahorros · Programado' }]} cuentasIncompletas={false} alGuardar={vi.fn()} alCancelar={vi.fn()} />
  </QueryClientProvider>,
)

beforeEach(() => { sesion.idOrganizacion = 'org_a' })

it('quien solo consulta ve los tipos, sus canales y sus cuentas, sin editar', () => {
  const html = renderizar(false)
  expect(html).toContain('Ahorro navideño')
  expect(html).toContain('Ventanilla')
  // El 9 es un certificado: no se ofrece como cuenta
  expect(html).toContain('Ahorros · Programado, ID 9')
  expect(html).not.toContain('Certificados · Estándar')
  expect(html).not.toContain('Crear tipo')
  expect(html).not.toContain('Editar')
})

it('quien administra puede crear y editar', () => {
  const html = renderizar(true)
  expect(html).toContain('Crear tipo')
  expect(html).toContain('Editar Ahorro navideño')
})

it('no muestra los tipos de otra cooperativa', () => {
  sesion.idOrganizacion = 'org_b'
  expect(renderizar(true)).not.toContain('Ahorro navideño')
})

it('al crear solo ofrece los canales del tipo base', () => {
  const html = formulario()
  expect(html).toContain('name="codigo"')
  expect(html).toContain('Ventanilla')
  expect(html).not.toContain('Cajero automático')
})

it('al editar no deja cambiar el código ni el tipo base y conserva una cuenta dada de baja', () => {
  const html = formulario(navidad)
  expect(html).not.toContain('name="codigo"')
  expect(html).not.toContain('<select')
  expect(html).toContain('name="activo"')
  expect(html).toContain('ID 9')
})
