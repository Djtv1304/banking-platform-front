import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HistorialReportesPage } from '@/features/reportes/pages/HistorialReportesPage'

const estado = vi.hoisted(() => ({ roles: ['ADMIN'] as string[], historial: {} as Record<string, unknown> }))

vi.mock('@/shared/theme', () => ({ useThemeStore: () => ({}) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...await importOriginal<typeof import('@tanstack/react-query')>(),
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => queryKey[1] === 'catalogo'
    ? { data: [{ codigo: 'TRX-01', nombre: 'Listado de transacciones', modulo: 'Caja', filtros: [], columnas: [], formatos: [], rangoMaximoDias: 31 }] }
    : estado.historial,
}))
vi.mock('@/features/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/features/auth')>(),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: { roles: estado.roles } }),
}))

const pintar = () => renderToStaticMarkup(<MemoryRouter><HistorialReportesPage /></MemoryRouter>)
const ejecucion = (idEjecucion: number, extra = {}) => ({ idEjecucion, codigo: 'TRX-01', usuarioId: 7, idAgencia: '002', fechaUtc: '2026-12-10T14:05:00', filtros: '{"desde":"2026-12-01"}', filas: 1250, formato: 'Vista', resultado: 'Exitoso', ...extra })

beforeEach(() => {
  estado.roles = ['ADMIN']
  estado.historial = { data: { items: [ejecucion(1), ejecucion(2, { codigo: 'SIS-01', resultado: 'Rechazado', formato: 'PDF' })], total: 40, page: 1, pageSize: 25 }, isFetching: false, error: null }
})

describe('HistorialReportesPage', () => {
  it('muestra reporte, filtros, formato y resultado; un código fuera del catálogo va tal cual', () => {
    const html = pintar()
    for (const texto of ['Listado de transacciones', 'desde: 01/12/2026', 'Vista previa', 'Exitoso', 'SIS-01', 'Rechazado', '40 registros · página 1 de 2']) expect(html).toContain(texto)
  })

  it('solo quien ve las de todos tiene la columna Usuario', () => {
    expect(pintar()).toContain('>Usuario</th>')
    estado.roles = ['CAJERO']
    expect(pintar()).not.toContain('>Usuario</th>')
  })

  it('vacío y error', () => {
    estado.historial = { data: { items: [], total: 0, page: 1, pageSize: 25 }, isFetching: false, error: null }
    expect(pintar()).toContain('No hay reportes generados con esos filtros')
    estado.historial = { data: undefined, isFetching: false, error: new Error('x'), refetch: vi.fn() }
    expect(pintar()).toContain('role="alert"')
  })
})
