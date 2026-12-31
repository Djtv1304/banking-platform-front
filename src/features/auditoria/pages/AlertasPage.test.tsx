import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
const sesion = vi.hoisted(() => ({ roles: ['ADMIN'] }))
vi.mock('@/features/auth', () => ({
  hasAnyRole: (roles: string[], permitidos: string[]) => roles.some((rol) => permitidos.includes(rol)),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: sesion }),
}))

import { ApiError } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import type { AlertaSeguridad, ReglaAlerta } from '@/features/auditoria/api/alertas.contract'
import type { EventoItem } from '@/features/auditoria/api/auditoria.contract'
import { TablaEventos } from '@/features/auditoria/components/TablaEventos'
import { AlertasPage } from '@/features/auditoria/pages/AlertasPage'

const LISTA = ['auditoria', 'alertas', 'todas', 1]
const ALERTA: AlertaSeguridad = {
  idAlerta: 15, codigoRegla: 'ACCESO_DENEGADO', nombreRegla: 'Accesos denegados', valorGrupo: '42', inicioVentanaUtc: '2026-12-03T10:00:00Z',
  finVentanaUtc: '2026-12-03T10:15:00Z', primerEventoId: 1, ultimoEventoId: 8, cantidadEventos: 8, estado: 'Nueva', revisadaPor: null,
  nombreRevisor: null, notaRevision: null, fechaCreacionUtc: '2026-12-03T10:15:05Z', fechaRevisionUtc: null,
}
const REGLA: ReglaAlerta = {
  codigo: 'ACCESO_DENEGADO', nombre: 'Accesos denegados', descripcion: 'Repetidos', codigoEvento: 'SEG_ACCESO_DENEGADO', filtroResultado: 'Fallido',
  filtroTexto: null, cantidadMinima: 5, ventanaMinutos: 15, agruparPor: 'Usuario', estado: 'A', fechaActualizacionUtc: '2026-12-01T10:00:00Z',
}
const EVENTO: EventoItem = {
  id: 1, idEvento: 'e1', codigoEvento: null, modulo: null, severidad: null, fechaHoraUtc: null, fechaHoraLocal: null, usuario: 42, nombreUsuario: null,
  agencia: null, canal: null, origen: null, resultado: null, tipoObjetivo: null, idObjetivo: null, correlacion: null, descripcion: null, formatoAnterior: false,
}
const malo = (campo: string) => `<img src=x onerror="${campo}">`

function pintar({ items = [ALERTA], reglas = [REGLA], error, idioma = 'es', nodo = <AlertasPage /> }: {
  items?: AlertaSeguridad[]; reglas?: ReglaAlerta[]; error?: ApiError; idioma?: 'es' | 'en'; nodo?: React.ReactNode
} = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  if (error) client.getQueryCache().build(client, { queryKey: LISTA }).setState({ status: 'error', error, fetchStatus: 'idle' })
  else client.setQueryData(LISTA, { items, total: items.length, nuevas: items.filter((a) => a.estado === 'Nueva').length, page: 1, pageSize: 15 })
  client.setQueryData(['auditoria', 'reglas-alerta'], reglas)
  const html = renderToStaticMarkup(
    <MemoryRouter><TranslationScope.Provider value={idioma}><QueryClientProvider client={client}>{nodo}</QueryClientProvider></TranslationScope.Provider></MemoryRouter>,
  )
  client.clear()
  return html
}
const botones = (html: string, texto: string) => [...html.matchAll(/<button.*?<\/button>/gs)].filter(([b]) => b.replace(/<[^>]*>/g, '').trim() === texto).length

beforeEach(() => { sesion.roles = ['ADMIN'] })

describe('alertas de seguridad', () => {
  it.each([['es', 'Alertas de seguridad', '1 alerta nueva'], ['en', 'Security alerts', '1 new alert']] as const)('lista y reglas en %s', (idioma, titulo, nuevas) => {
    const html = pintar({ idioma })
    for (const texto of [titulo, 'Accesos denegados', '#15', '15 min']) expect(html).toContain(texto)
    expect(html.toLowerCase()).toContain(nuevas.toLowerCase())
  })

  it('solo ADMIN revisa, y solo una alerta nueva', () => {
    expect(botones(pintar(), 'Revisar')).toBe(1)
    expect(botones(pintar({ items: [{ ...ALERTA, estado: 'Revisada' }] }), 'Revisar')).toBe(0)
    sesion.roles = ['AUDITOR']
    expect(botones(pintar(), 'Revisar')).toBe(0)
  })

  it('un error muestra su código de soporte y no la tabla', () => {
    const html = pintar({ error: new ApiError('No disponible', 503, 'SERVICIO', [], 'traza-2183-abcdef') })
    for (const texto of ['No disponible', 'traza-2183-abcdef', 'Reintentar']) expect(html).toContain(texto)
    expect(html).not.toContain('Listado de alertas de seguridad')
  })

  it('ningún texto recibido se interpreta como HTML', () => {
    const html = pintar({
      items: [{ ...ALERTA, nombreRegla: malo('regla'), valorGrupo: malo('grupo') }],
      reglas: [{ ...REGLA, nombre: malo('nombre'), descripcion: malo('detalle') }],
    }) + pintar({ nodo: <TablaEventos titulo="Eventos" eventos={[{ ...EVENTO, descripcion: malo('evento'), nombreUsuario: malo('usuario') }]} /> })
    for (const campo of ['regla', 'grupo', 'nombre', 'detalle', 'evento', 'usuario']) expect(html).toContain(`onerror=&quot;${campo}&quot;&gt;`)
    expect(html).not.toContain('<img')
  })
})
