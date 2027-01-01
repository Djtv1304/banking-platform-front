import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Cliente } from '@/features/clientes/api/clientes.contract'
import { FichaClientePage } from '@/features/clientes/pages/FichaClientePage'
import { TranslationScope } from '@/shared/i18n/translation-scope'

const h = vi.hoisted(() => ({ funciones: [] as string[], roles: ['ASESOR'] as string[], modulos: undefined as string[] | undefined, organizacion: 'org-a', principal: undefined as number | undefined }))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', async () => ({
  permiteModulo: (await import('@/features/auth/lib/modulos')).permiteModulo,
  usePuedeFuncion: (funcion: string) => h.funciones.includes(funcion),
  useAuthStore: (selector: (estado: unknown) => unknown) => selector({ user: { roles: h.roles, modulos: h.modulos, idOrganizacion: h.organizacion, idUsuario: 'asesor-qa' } }),
  usePermisos: () => [],
}))
vi.mock('@/features/catalogos', () => ({ useAgencias: () => ({ data: [{ idAgencia: '001', nombre: 'Matriz Quito' }] }) }))
vi.mock('@/features/clientes/components/GestionCliente', () => ({
  GestionCliente: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('@/features/clientes/components/GestionRiesgo', () => ({ GestionRiesgo: () => <p>seccion-riesgo</p> }))
vi.mock('@/features/clientes/components/GestionDirecciones', () => ({ GestionDirecciones: () => <p>seccion-direcciones</p> }))
vi.mock('@/features/clientes/components/ArchivosCliente', () => ({
  ArchivosCliente: ({ puedeVer, puedeSubir }: { puedeVer: boolean; puedeSubir: boolean }) =>
    <p>{puedeVer && 'consulta-archivos'} {puedeSubir && 'subida-archivos'}</p>,
}))
vi.mock('@/features/clientes/components/FirmantesCliente', () => ({ FirmantesCliente: () => <p>historial-firmantes</p> }))
vi.mock('@/features/clientes/components/HistorialCliente', () => ({ HistorialCliente: () => null }))
vi.mock('@/features/clientes/components/IndicadorHabilitacion', () => ({ IndicadorHabilitacion: () => <p>habilitacion</p> }))
vi.mock('@/features/clientes/components/CampoEnmascarado', () => ({
  CampoEnmascarado: ({ campo, valor }: { campo: string; valor: string }) => <span data-campo={campo}>{valor}</span>,
}))

const cliente: Cliente = {
  idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'María', apellidos: 'Pérez',
  razonSocial: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, estado: 'Activo',
  email: 'm***@correo.ec', telefonoCelular: '******4567', telefonoConvencional: null, fechaNacimiento: '1992-05-14',
  fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
}
vi.mock('@/features/clientes/hooks/useConsultaClientes', () => ({
  useCliente: () => ({ data: { ...cliente, idClientePrincipal: h.principal }, isPending: false, isError: false, error: null }),
  useArchivosCliente: () => ({ data: undefined, isError: false, isSuccess: false }),
}))

const render = (hash = '', idioma: 'es' | 'en' = 'es', cache = new QueryClient()) => renderToStaticMarkup(
  <TranslationScope.Provider value={idioma}>
  <QueryClientProvider client={cache}>
  <MemoryRouter initialEntries={[`/clientes-busqueda/42${hash}`]}>
    <Routes><Route path="/clientes-busqueda/:idCliente" element={<FichaClientePage />} /></Routes>
  </MemoryRouter>
  </QueryClientProvider>
  </TranslationScope.Provider>,
)

beforeEach(() => { h.funciones = ['clientes.consultar']; h.roles = ['ASESOR']; h.organizacion = 'org-a'; h.principal = undefined })

describe('E5-05 · ficha con datos enmascarados por sección', () => {
  it('muestra el historial simulado solo a roles de ficha completa sin compartir caché entre organizaciones', () => {
    const cache = new QueryClient()
    cache.setQueryData(['clientes', 42, 'consultas-externas', 'org-a', 'asesor-qa', undefined, null], {
      simulado: true, opciones: [], siguiente: null,
      historial: [{ idConsulta: 15, idConsentimiento: 902, finalidad: 'CONSULTA_IDENTIDAD',
        versionAviso: 1, fecha: '2026-12-29T18:00:00Z',
        fechaConsentimiento: '2026-12-28T18:00:00Z', resultado: 'ENCONTRADO' }],
    })
    const hash = '#ficha-consultas-externas'
    expect(render(hash, 'es', cache)).toContain('Historial de consultas')
    expect(render(hash, 'es', cache)).toContain('#902')
    expect(render(hash, 'es', cache)).toContain('Encontrado')
    h.organizacion = 'org-b'
    expect(render(hash, 'es', cache)).not.toContain('#902')
    h.roles = ['CAJERO']
    expect(render(hash, 'es', cache)).not.toContain('Consultas externas')
  })
  // REQ asvs 1.2.1 — React trata la etiqueta y la ayuda de la entidad como texto.
  it('muestra la etiqueta y ayuda de la propia entidad, sin interpretar marcado', () => {
    const cache = new QueryClient()
    const ambito = ['personalizacion', 'org-a', 'asesor-qa', 'es-EC']
    cache.setQueryData([...ambito, 'etiquetas'], [{ clave: 'cliente', texto: '<Socio>' }])
    cache.setQueryData([...ambito, 'clientes.ficha', '1'], { texto: '<b>Ayuda de prueba</b>', manualClave: null })
    const html = render('', 'es', cache)
    expect(html).toContain('&lt;Socio&gt;')
    expect(html).toContain('&lt;b&gt;Ayuda de prueba&lt;/b&gt;')
    expect(html).not.toContain('<b>Ayuda de prueba</b>')
    h.organizacion = 'org-b'
    expect(render('', 'es', cache)).not.toContain('Ayuda de prueba')
    expect(render('', 'es', cache)).not.toContain('&lt;Socio&gt;')
  })
  it('usa CampoEnmascarado para documento, correo y celular y muestra la agencia de registro', () => {
    const html = render()
    expect(html).toContain('data-campo="identificacion"')
    expect(html).not.toContain('data-campo="email"')
    const contacto = render('#ficha-contacto')
    expect(contacto).toContain('data-campo="email"')
    expect(contacto).toContain('data-campo="telefonoCelular"')
    expect(contacto).not.toContain('data-campo="identificacion"')
    expect(html).toContain('001 · Matriz Quito')
    expect(html).toContain('habilitacion')
    expect(html).toContain('Identidad')
    expect(html).toContain('Contacto')
    expect(html).toContain('historial-firmantes')
  })

  it('el cajero (solo consulta) ve la ficha reducida: sin direcciones, riesgo ni habilitación', () => {
    h.roles = ['CAJERO']
    const html = render()
    expect(html).not.toContain('habilitacion')
    expect(html).not.toContain('seccion-direcciones')
    expect(html).not.toContain('historial-firmantes')
    expect(html).not.toContain('>Direcciones</button>')
    expect(html).not.toContain('>Riesgo</button>')
    expect(html).not.toContain('Buró de crédito')
    expect(render('#riesgo-titulo')).toContain('data-campo="identificacion"')
  })

  it('la ficha que se unió a otra lleva a la vigente (CLI-I02)', () => {
    expect(render()).not.toContain('Abrir la ficha vigente')
    h.principal = 77
    expect(render()).toContain('Esta ficha se unió a la #77.')
    expect(render()).toContain('href="/clientes-busqueda/77"')
  })

  it('el asesor puede abrir Créditos desde la ficha', () => {
    expect(render()).toContain('Abrir solicitudes en Créditos')
    expect(render()).not.toContain('Verificando si hay un reporte vigente')
    expect(render('#ficha-buro')).not.toContain('Verificando si hay un reporte vigente')
  })

  it('sin el módulo de créditos no ofrece solicitudes ni situación financiera', () => {
    h.modulos = ['clientes']
    const html = render()
    h.modulos = undefined
    expect(html).not.toContain('Abrir solicitudes en Créditos')
    expect(html).not.toContain('Situación financiera')
  })

  it('con las funciones correspondientes muestra direcciones y riesgo', () => {
    h.funciones = ['clientes.consultar', 'clientes.direcciones.consultar', 'clientes.riesgo.consultar']
    const html = render('#riesgo-titulo')
    expect(html).toContain('seccion-direcciones')
    expect(html).toContain('seccion-riesgo')
    expect(html).toMatch(/role="tab" aria-selected="true"[^>]*>Riesgo<\/button>/)
  })

  it('respeta los permisos independientes de consulta y carga de archivos', () => {
    expect(render()).not.toContain('ficha-archivos')
    h.funciones.push('clientes.archivos.consultar')
    expect(render()).toContain('consulta-archivos')
    expect(render()).not.toContain('subida-archivos')
    h.funciones = ['clientes.consultar', 'clientes.archivos.gestionar']
    expect(render()).toContain('subida-archivos')
    expect(render()).not.toContain('consulta-archivos')
  })
})

it('traduce la ficha sin cambiar la pestaña por hash ni revelar datos', () => {
  const html = render('', 'en')
  expect(html).toContain('>Identity</button>')
  expect(html).toContain('>Client type</dt>')
  expect(html).toContain('******4065')
  expect(html).not.toContain('1992-05-14')
  h.funciones.push('clientes.riesgo.consultar')
  const riesgo = render('#riesgo-titulo', 'en')
  expect(riesgo).toContain('seccion-riesgo')
  expect(riesgo).not.toContain('lang="es"')
  const productos = render('#ficha-productos', 'en')
  expect(productos).toContain('>Products</h2>')
  expect(productos).toContain('habilitacion')
})
