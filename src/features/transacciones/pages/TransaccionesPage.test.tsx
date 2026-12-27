import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TransaccionesPage } from '@/features/transacciones/pages/TransaccionesPage'

const estado = vi.hoisted(() => ({
  contexto: { idAgencia: '001', alcanceGlobal: false } as { idAgencia: string; alcanceGlobal: boolean },
  roles: ['SUPERVISOR'] as string[],
  lista: {} as Record<string, unknown>,
  params: [] as Record<string, string>[],
  /** Lo que pide el detalle; null = diálogo cerrado */
  detalle: null as number | null,
}))

// El barril de UI trae el selector de tema, que lee `window` al cargarse
vi.mock('@/shared/theme', () => ({ useThemeStore: () => ({}) }))

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: estado.contexto }) }))

vi.mock('@/features/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/features/auth')>(),
  CUENTAS_ROLES: { consultar: ['SUPERVISOR', 'ADMIN'] },
  hasAnyRole: (roles: string[], permitidos: string[]) => roles.some((rol) => permitidos.includes(rol)),
  obtenerContextoAgencias: vi.fn(),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: { roles: estado.roles } }),
}))

// La solicitud del reverso de ventanilla (E7-08) se prueba en su módulo
vi.mock('@/features/caja', () => ({
  efectivoDeTransaccion: () => null,
  puedeSolicitarReverso: () => false,
  SolicitudReverso: () => null,
}))

vi.mock('@/features/catalogos', () => ({
  useAgencias: () => ({ data: [{ idAgencia: '001', nombre: 'Matriz' }, { idAgencia: '002', nombre: 'Norte' }] }),
  useCanales: () => ({ data: [{ idCanal: 2, nombreCanal: 'Ventanilla' }] }),
}))

vi.mock('@/features/transacciones/hooks/useTransacciones', () => ({
  useTransacciones: (params: Record<string, string>) => {
    estado.params.push(params)
    return estado.lista
  },
  useTransaccion: (id: number | null) => {
    estado.detalle = id
    return { isPending: true }
  },
}))

const PAGINA = {
  items: [
    { idTransaccion: 41, numeroComprobante: 'CMP-000041', tipoTransaccion: 'Deposito', idCuenta: 7, idCanal: 2, idAgencia: '001', monto: 125.5, estado: 'Completada', fechaHoraSistema: '2026-12-05T09:15:00-05:00' },
    { idRechazoSinCuenta: 5, cuentaSolicitada: 999, tipoTransaccion: 'Retiro', idCanal: null, idAgencia: '001', idJornadaCaja: 9, monto: 20, codigoRespuesta: '14', estado: 'Rechazada', fechaHoraSistema: '2026-12-05T10:00:00-05:00', creadoPor: 12 },
  ],
  page: 1,
  pageSize: 20,
  total: 2,
}

const pintar = (ruta = '/transacciones') =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[ruta]}>
      <TransaccionesPage />
    </MemoryRouter>,
  )

beforeEach(() => {
  estado.contexto = { idAgencia: '001', alcanceGlobal: false }
  estado.roles = ['SUPERVISOR']
  estado.lista = { data: PAGINA, isPending: false, isFetching: false, error: null }
  estado.params = []
  estado.detalle = null
})

describe('TransaccionesPage', () => {
  it('se puede filtrar por aportes y por pagos de redención de certificados', () => {
    const html = pintar()
    expect(html).toContain('<option value="Aporte_Certificado">Aporte a certificados</option>')
    expect(html).toContain('<option value="Redencion_Certificado">Pago de redención de certificados</option>')
  })

  it('se puede filtrar por desembolsos de crédito, pagos de intereses y cobros de comisión', () => {
    const html = pintar()
    expect(html).toContain('<option value="Desembolso_Credito">Desembolso de crédito</option>')
    expect(html).toContain('<option value="Pago_Interes">Pago de intereses</option>')
    expect(html).toContain('<option value="Cobro_Comision">Cobro de comisión</option>')
    expect(html).not.toContain('<option value="Comision">')
  })

  it('el supervisor ve su agencia, sin elegir otra, y la consulta no la envía', () => {
    const html = pintar()
    expect(html).toContain('Agencia 001 · Matriz')
    expect(html).not.toContain('id="trx-agencia"')
    expect(estado.params.at(-1)).not.toHaveProperty('idAgencia')
  })

  it('pinta transacciones y rechazos sin cuenta', () => {
    const html = pintar()
    expect(html).toContain('CMP-000041')
    expect(html).toContain('Depósito')
    expect(html).toContain('Ventanilla')
    expect(html).toContain('href="/cuentas/7"')
    expect(html).toContain('999 (no existe)')
    expect(html).toContain('Rechazada')
    expect(html).toContain('1–2 de 2')
  })

  it('sin permiso de cuentas muestra el id sin enlace', () => {
    estado.roles = ['AUDITOR']
    const html = pintar()
    expect(html).not.toContain('href="/cuentas/7"')
    expect(html).toContain('ID 7')
  })

  it('con alcance global se elige la agencia, con «Todas» por defecto', () => {
    estado.contexto = { idAgencia: '001', alcanceGlobal: true }
    const html = pintar()
    expect(html).toContain('id="trx-agencia"')
    expect(html).toMatch(/<option value=""[^>]*>Todas<\/option>/)
    expect(html).not.toContain('<p class="mt-2 text-base text-muted-foreground">Agencia')
  })

  it('abre la transacción que trae el enlace del asiento', () => {
    pintar('/transacciones?transaccion=77')
    expect(estado.detalle).toBe(77)
  })

  it.each(['', '0', '-3', '1.5', 'abc'])('ignora un número de transacción que no vale: «%s»', (valor) => {
    pintar(`/transacciones?transaccion=${valor}`)
    expect(estado.detalle).toBeNull()
  })

  it('avisa cuando no hay resultados', () => {
    estado.lista = { data: { ...PAGINA, items: [], total: 0 }, isPending: false, isFetching: false, error: null }
    expect(pintar()).toContain('No hay transacciones con esos filtros')
  })
})
