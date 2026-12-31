import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
const sesion = vi.hoisted(() => ({ roles: ['ADMIN'] }))
vi.mock('@/features/auth', () => ({
  CLIENTES_ROLES: { consultar: ['ASESOR', 'CAJERO', 'SUPERVISOR', 'ADMIN'] },
  hasAnyRole: (roles: string[], permitidos: string[]) => roles.some((rol) => permitidos.includes(rol)),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: sesion }),
}))

import { apiClient } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { buscarClientes, listarEnvios, obtenerEnvio } from '@/features/notificaciones/api/notificaciones.api'
import { detalleEnvioSchema, filtrosEnviosSchema, type FiltrosEnvios } from '@/features/notificaciones/api/notificaciones.contract'
import { diaEcuador, fechaHora, textoMotivo } from '@/features/notificaciones/lib/presentacion'
import { DetalleAviso, HistorialAvisosPage } from '@/features/notificaciones/pages/HistorialAvisosPage'

const ENVIO = {
  idEnvio: 5,
  evento: 'RETIRO_CAJA',
  categoria: 'OPERACION',
  estado: 'Entregado',
  motivoNoEnvio: null,
  idCliente: 11,
  cliente: 'Ana Prueba',
  idUsuario: null,
  creadoUtc: '2026-12-28T15:00:00Z',
  finUtc: '2026-12-28T15:00:08Z',
} as const
const intento = { proveedor: 'SIMULADOR', inicioUtc: '2026-12-28T15:00:00Z', finUtc: '2026-12-28T15:00:01Z' }
const DETALLE = {
  ...ENVIO,
  remitente: 'Cooperativa de prueba',
  asunto: 'Retiro realizado',
  texto: 'Se realizó un retiro.',
  versionPlantilla: null,
  viasMinimas: 1,
  proximoUtc: null,
  intentos: [
    { ...intento, canal: 'SMS', numero: 1, destino: '******4567', resultado: 'Fallido', detalle: 'CANAL_NO_DISPONIBLE' },
    { ...intento, canal: 'CORREO', numero: 1, destino: 'a***@example.com', resultado: 'Entregado', detalle: null },
  ],
  aplazamientos: [{ motivo: 'FUERA_DE_HORARIO', registradoUtc: '2026-12-29T02:00:00Z', hastaUtc: '2026-12-29T12:00:00Z' }],
}
const FILTROS: FiltrosEnvios = { desde: '2026-12-22', hasta: '2026-12-28', idCliente: '', evento: '', canal: '', estado: '' }

beforeEach(() => {
  vi.restoreAllMocks()
  sesion.roles = ['ADMIN']
})

describe('consulta del historial', () => {
  it('envía solo los filtros elegidos y nunca la entidad', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [ENVIO], page: 2, pageSize: 25, total: 26 } })
    await listarEnvios({ ...FILTROS, canal: 'SMS', estado: 'Fallido' }, 2, 25)
    expect(get).toHaveBeenCalledWith('/api/v1/notificaciones/envios', {
      params: { desde: '2026-12-22', hasta: '2026-12-28', canal: 'SMS', estado: 'Fallido', page: 2, pageSize: 25 },
    })
  })

  it('pide el detalle por id y busca clientes con el nombre en el cuerpo', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: DETALLE })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { items: [], total: 0 } })
    expect((await obtenerEnvio(5)).intentos).toHaveLength(2)
    await buscarClientes('ana')
    expect(get).toHaveBeenCalledWith('/api/v1/notificaciones/envios/5')
    expect(post).toHaveBeenCalledWith('/api/v1/clientes/busqueda', { nombre: 'ana', page: 1, pageSize: 10 }, { signal: undefined })
  })

  it.each([
    [{ desde: '' }, 'desde'],
    [{ hasta: '2026-12-21' }, 'hasta'],
    [{ desde: '2025-01-01' }, 'hasta'],
    [{ idCliente: '1a' }, 'idCliente'],
    [{ evento: 'retiro' }, 'evento'],
  ])('rechaza %j antes de consultar', (cambio, campo) => {
    const resultado = filtrosEnviosSchema.safeParse({ ...FILTROS, ...cambio })
    expect(resultado.error?.issues.map((i) => i.path[0])).toContain(campo)
  })
})

describe('presentación', () => {
  it('usa la hora de Ecuador y conserva los códigos que no conoce', () => {
    expect(fechaHora('2026-12-28T03:00:00Z', 'es')).toContain('27')
    expect(diaEcuador(0, new Date('2026-12-28T03:00:00Z'))).toBe('2026-12-27')
    expect(textoMotivo('CODIGO_NUEVO', (m) => m)).toBe('CODIGO_NUEVO')
    expect(textoMotivo(null, (m) => m)).toBe('—')
  })

  const pintar = (idioma: 'es' | 'en', nodo: React.ReactNode) => {
    const client = new QueryClient()
    const dia = { desde: diaEcuador(-6), hasta: diaEcuador(), idCliente: '', evento: '', canal: '', estado: '' }
    client.setQueryData(['notificaciones', 'envios', dia, 1], { items: [ENVIO], page: 1, pageSize: 25, total: 1 })
    client.setQueryData(['notificaciones', 'envio', 5], detalleEnvioSchema.parse(DETALLE))
    const html = renderToStaticMarkup(
      <TranslationScope.Provider value={idioma}><QueryClientProvider client={client}>{nodo}</QueryClientProvider></TranslationScope.Provider>,
    )
    client.clear()
    return html
  }

  it.each([['es', 'Historial de avisos', 'Entregado'], ['en', 'Notice history', 'Delivered']] as const)('lista en %s', (idioma, titulo, estado) => {
    const html = pintar(idioma, <HistorialAvisosPage />)
    for (const texto of [titulo, estado, 'Ana Prueba · #11', 'RETIRO_CAJA']) expect(html).toContain(texto)
  })

  it('el auditor filtra por número: no tiene permiso para buscar clientes', () => {
    expect(pintar('es', <HistorialAvisosPage />)).toContain('role="combobox"')
    sesion.roles = ['AUDITOR']
    const html = pintar('es', <HistorialAvisosPage />)
    expect(html).toContain('Número de cliente')
    expect(html).not.toContain('role="combobox"')
  })

  it('un aviso entregado conserva por qué esperó', () => {
    const html = pintar('es', <DetalleAviso idEnvio={5} destinatario={() => 'Ana Prueba'} />)
    for (const texto of ['Aplazamientos', 'Cobranza fuera de horario', fechaHora('2026-12-29T02:00:00Z', 'es')]) expect(html).toContain(texto)
  })

  it('el detalle muestra el texto por canal y por qué no se usó una plantilla', () => {
    const client = new QueryClient()
    client.setQueryData(['notificaciones', 'envio', 6], detalleEnvioSchema.parse({
      ...DETALLE,
      contenidos: [{ canal: 'SMS', asunto: 'Retiro', texto: 'Se debitó 20,00 dólares.', version: 3 }],
      motivoSinPlantilla: 'PLANTILLA_SIN_APROBAR',
    }))
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><DetalleAviso idEnvio={6} destinatario={() => 'Ana'} /></QueryClientProvider>)
    client.clear()
    for (const texto of ['Texto por SMS · versión 3', 'Se debitó 20,00 dólares.', 'Texto del sistema', 'ninguna versión aprobada']) expect(html).toContain(texto)
  })

  it('explica por qué un SMS largo no usó la plantilla', () => {
    expect(textoMotivo('SMS_DEMASIADO_LARGO', (m) => m)).toContain('no cabía en un SMS')
  })

  it('el contenido de un aviso con HTML se muestra como texto', () => {
    const client = new QueryClient()
    const malo = '<img src=x onerror="aviso">'
    client.setQueryData(['notificaciones', 'envio', 7], detalleEnvioSchema.parse({ ...DETALLE, asunto: malo, texto: malo, remitente: malo }))
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><DetalleAviso idEnvio={7} destinatario={() => malo} /></QueryClientProvider>)
    client.clear()
    expect(html).toContain('&lt;img src=x onerror=&quot;aviso&quot;&gt;')
    expect(html).not.toContain('<img')
  })

  it('el detalle muestra cada intento con su motivo y el contacto enmascarado', () => {
    const html = pintar('es', <DetalleAviso idEnvio={5} destinatario={() => 'Ana Prueba'} />)
    for (const texto of ['******4567', 'El canal no respondió.', 'a***@example.com', 'Se realizó un retiro.']) expect(html).toContain(texto)
  })
})
