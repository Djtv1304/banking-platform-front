import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Cliente } from '@/features/clientes/api/clientes.contract'
import { GestionCliente } from '@/features/clientes/components/GestionCliente'

const h = vi.hoisted(() => ({ funciones: [] as string[], roles: ['ASESOR'] }))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', () => ({
  usePuedeFuncion: (funcion: string) => h.funciones.includes(funcion),
  useAuthStore: (selector: (estado: unknown) => unknown) => selector({ user: { roles: h.roles } }),
  usePermisos: () => [],
}))
vi.mock('@/features/clientes/components/HistorialCliente', () => ({ HistorialCliente: () => null }))

const base: Cliente = {
  idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'María', apellidos: 'Pérez',
  razonSocial: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, estado: 'Activo',
  email: 'm***@correo.ec', telefonoCelular: '******4567', telefonoConvencional: null, fechaNacimiento: '1992-05-14',
  fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
}

const render = (cliente: Partial<Cliente> = {}) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}>
    <GestionCliente cliente={{ ...base, ...cliente }}><h1>María Pérez</h1></GestionCliente>
  </QueryClientProvider>,
)

beforeEach(() => { h.funciones = ['clientes.editar', 'clientes.cambiarEstado', 'clientes.verHistorial']; h.roles = ['ASESOR'] })

describe('E5-04 / E5-07 · acciones visibles en la ficha', () => {
  it('muestra editar, historial y un botón por cada cambio de estado permitido', () => {
    const html = render()
    for (const texto of ['Editar datos', 'Ver historial', 'Inactivar', 'Suspender', 'Bloquear', 'Eliminar cliente']) {
      expect(html).toContain(texto)
    }
    expect(html).not.toContain('Desbloquear')
  })

  it('con el cliente bloqueado ofrece desbloquear y eliminar, pero no editar', () => {
    const html = render({ estado: 'Bloqueado' })
    expect(html).toContain('Desbloquear')
    expect(html).toContain('Eliminar cliente')
    expect(html).not.toContain('Editar datos')
    expect(html).toContain('sus datos no se pueden editar')
  })

  it('un cliente eliminado no ofrece cambios de estado ni edición', () => {
    const html = render({ estado: 'Eliminado' })
    expect(html).not.toContain('Eliminar cliente')
    expect(html).not.toContain('Editar datos')
    expect(html).toContain('Ver historial')
  })

  it('la unión de fichas es del asesor, el supervisor y el administrador, y no de una ficha eliminada (CLI-I02)', () => {
    expect(render()).toContain('Unir con otra ficha')
    expect(render({ estado: 'Eliminado' })).not.toContain('Unir con otra ficha')
    h.roles = ['CAJERO']
    expect(render()).not.toContain('Unir con otra ficha')
  })

  it('sin la función de cambiar estado no aparecen los botones de estado', () => {
    h.funciones = ['clientes.editar']
    const html = render()
    expect(html).toContain('Editar datos')
    expect(html).not.toContain('Bloquear')
    expect(html).not.toContain('Eliminar cliente')
  })
})
