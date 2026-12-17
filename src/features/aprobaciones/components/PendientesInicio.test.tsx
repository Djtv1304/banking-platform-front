import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MAXIMO_PENDIENTES_INICIO, PendientesInicio } from '@/features/aprobaciones/components/PendientesInicio'

const estado = vi.hoisted(() => ({
  puedeVer: true,
  bandeja: {} as Record<string, unknown>,
}))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', () => ({ useActividadReciente: () => true }))
vi.mock('@/features/aprobaciones/hooks/useAprobaciones', () => ({
  useAccesosAprobaciones: () => ({ data: { puedeVer: estado.puedeVer } }),
  useClaveAprobaciones: () => ['aprobaciones', 'u1', '001'],
}))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => estado.bandeja }))
vi.mock('@/features/aprobaciones/api/aprobaciones.api', () => ({ obtenerBandeja: vi.fn() }))

const solicitud = (id: number, puedeAprobar = true) => ({
  idSolicitud: id,
  codigoTransaccion: 'PRD-SUBPRODUCTO',
  tipoObjetivo: 'SubProducto',
  idObjetivo: '7041',
  idAgencia: '001',
  estado: 'Pendiente',
  fechaSolicitud: '2026-11-30T15:00:00Z',
  solicitante: { sujeto: 'user_1', nombre: 'Ana Pérez', idInterno: 8 },
  resolutor: null,
  fechaResolucion: null,
  comentario: null,
  codigoError: null,
  puedeAprobar,
  puedeRechazar: puedeAprobar,
  puedeCancelar: false,
})

const html = () => renderToStaticMarkup(<MemoryRouter><PendientesInicio /></MemoryRouter>)

beforeEach(() => {
  estado.puedeVer = true
  estado.bandeja = { isPending: false, isError: false, data: { items: [solicitud(70), solicitud(71, false)], total: 2 } }
})

describe('PendientesInicio', () => {
  it('sin permiso de aprobaciones no pinta nada', () => {
    estado.puedeVer = false
    expect(html()).toBe('')
  })

  it('lista las solicitudes reales con su enlace, el total y quién la pidió', () => {
    const salida = html()
    expect(salida).toContain('Pendientes por revisar')
    expect(salida).toContain('(2)')
    expect(salida).toContain('href="/aprobaciones/70"')
    expect(salida).toContain('Solicitud #70 · Modelo comercial 7041')
    expect(salida).toContain('Ana Pérez(8)')
    expect(salida).toContain('href="/aprobaciones"')
    expect(salida.match(/Te toca/g)).toHaveLength(1)
  })

  it(`muestra como máximo ${MAXIMO_PENDIENTES_INICIO}`, () => {
    estado.bandeja = { isPending: false, isError: false, data: { items: Array.from({ length: 9 }, (_, i) => solicitud(i + 1)), total: 9 } }
    expect(html().match(/href="\/aprobaciones\/\d+"/g)).toHaveLength(MAXIMO_PENDIENTES_INICIO)
  })

  it('explica la carga, el vacío y el error sin datos de ejemplo', () => {
    estado.bandeja = { isPending: true, isError: false }
    expect(html()).toContain('Consultando solicitudes pendientes')
    estado.bandeja = { isPending: false, isError: false, data: { items: [], total: 0 } }
    expect(html()).toContain('No tienes solicitudes pendientes.')
    estado.bandeja = { isPending: false, isError: true }
    expect(html()).toContain('No se pudieron consultar las solicitudes pendientes.')
  })
})
