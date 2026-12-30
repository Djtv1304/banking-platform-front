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

import { ApiError, apiClient } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { crearVersion, descargarAdjunto, guardarPreferencias, obtenerVersionesAnteriores, simularAviso, subirAdjunto } from '@/features/notificaciones/api/plantillas.api'
import { plantillaDetalleSchema, preferenciasSchema, textoSchema } from '@/features/notificaciones/api/plantillas.contract'
import { cambiadasPorOtra, exigeRespaldo, leerMonto, unirVersiones, validarPreferencias } from '@/features/notificaciones/lib/plantillas'
import { PlantillasAvisosPage } from '@/features/notificaciones/pages/PlantillasAvisosPage'
import { ErrorAlGuardar, PreferenciasCliente } from '@/features/notificaciones/pages/PreferenciasAvisosPage'

const RESUMEN = { idPlantilla: 5, evento: 'CUOTA_POR_VENCER', canal: 'SMS', tipoCliente: 'TODOS', versionVigente: 1, versionAbierta: 2, estadoAbierta: 'Borrador' } as const
const VERSION = {
  idVersion: 2, idPlantilla: 5, numero: 2, estado: 'Borrador', vigente: false, asunto: 'Su cuota', cuerpo: 'Vence {{fecha_vencimiento}}. {{baja}}',
  vigenciaDesde: null, vigenciaHasta: null, inicioUtc: null, finUtc: null, motivoRechazo: 'Falta el monto', creadoPor: 'Ana Uno',
  creadoUtc: '2026-12-29T15:00:00Z', aprobadoPor: null, aprobadoUtc: null, esPropia: true, adjuntos: [],
}
const DETALLE = {
  ...RESUMEN,
  versiones: [VERSION, { ...VERSION, idVersion: 1, numero: 1, estado: 'Aprobada', vigente: true, motivoRechazo: null, aprobadoPor: 'Luis Dos', aprobadoUtc: '2026-12-28T15:00:00Z', inicioUtc: '2026-12-28T15:00:00Z' }],
}
const CATALOGO = {
  eventos: [{ codigo: 'CUOTA_POR_VENCER', nombre: 'Recordatorio de cuota', categoria: 'INFORMATIVO', obligatorio: false, variables: [] }],
  canales: ['SMS', 'CORREO'], tiposCliente: ['TODOS'], maxSms: 450, maxAdjuntos: 3,
}
const PREFERENCIAS = {
  idCliente: 11, cliente: 'Ana Prueba', canales: ['SMS', 'CORREO'], horaDesde: '08:00:00', horaHasta: '20:00:00', montoMinimo: 100,
  suscripciones: [
    { tipo: 'INFORMATIVO', activa: true, ultimaAccion: null, acciones: ['BAJA', 'OPOSICION'] },
    { tipo: 'COMERCIAL', activa: false, ultimaAccion: 'ALTA', acciones: ['CONFIRMACION', 'BAJA', 'OPOSICION'] },
  ],
  historial: [{ tipo: 'COMERCIAL', accion: 'ALTA', medio: 'OFICINA', referencia: 'Formulario 12', versionTexto: 'Promociones v1', otorgante: 'TITULAR', registradoUtc: '2026-12-29T15:00:00Z' }],
  obligatorios: [{ evento: 'MOVIMIENTO_DEBITO', nombre: 'Débito o retiro' }, { evento: 'PIN_CAMBIADO', nombre: 'Cambio de clave de la tarjeta' }],
}
const TEXTO = { asunto: 'A', cuerpo: 'B', vigenciaDesde: '', vigenciaHasta: '' }
const FORM = { canales: ['SMS' as const], horaDesde: '', horaHasta: '', montoMinimo: '' }

beforeEach(() => {
  vi.restoreAllMocks()
  sesion.roles = ['ADMIN']
})

describe('peticiones', () => {
  it('crea la versión sin enviar la entidad y con las fechas vacías como null', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: DETALLE })
    await crearVersion({ evento: 'CUOTA_POR_VENCER', canal: 'SMS', tipoCliente: 'TODOS' }, TEXTO)
    expect(post).toHaveBeenCalledWith('/api/v1/notificaciones/plantillas/versiones', {
      evento: 'CUOTA_POR_VENCER', canal: 'SMS', tipoCliente: 'TODOS', asunto: 'A', cuerpo: 'B', vigenciaDesde: null, vigenciaHasta: null,
    })
  })

  it('pide las versiones anteriores a un número', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { ...DETALLE, antesDe: null } })
    expect((await obtenerVersionesAnteriores(5, 26)).antesDe).toBeNull()
    expect(get).toHaveBeenCalledWith('/api/v1/notificaciones/plantillas/5', { params: { antesDe: 26 } })
  })

  it('guarda y simula las preferencias del cliente', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: PREFERENCIAS })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { seEnvia: false, obligatorio: false, motivo: 'MONTO_MENOR_AL_MINIMO', canales: [], proximoUtc: null } })
    const datos = { canales: ['SMS' as const], horaDesde: null, horaHasta: null, montoMinimo: 100 }
    expect((await guardarPreferencias(11, datos)).montoMinimo).toBe(100)
    expect(put).toHaveBeenCalledWith('/api/v1/notificaciones/clientes/11/preferencias', datos)
    expect((await simularAviso(11, 'CUOTA_POR_VENCER', 20)).seEnvia).toBe(false)
    expect(post).toHaveBeenCalledWith('/api/v1/notificaciones/clientes/11/preferencias/simulacion', { evento: 'CUOTA_POR_VENCER', monto: 20 })
  })

  it('sube el PDF como formulario y rechaza una descarga que no es PDF', async () => {
    const postForm = vi.spyOn(apiClient, 'postForm').mockResolvedValue({ data: DETALLE })
    const archivo = new File(['%PDF'], 'tarifas.pdf', { type: 'application/pdf' })
    await subirAdjunto(2, archivo)
    expect((postForm.mock.calls[0][1] as FormData).get('archivo')).toBeInstanceOf(File)
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: new Blob(['x'], { type: 'application/pdf' }) })
    await expect(descargarAdjunto(2, 1)).resolves.toBeInstanceOf(Blob)
    get.mockResolvedValue({ data: new Blob(['<html>'], { type: 'text/html' }) })
    await expect(descargarAdjunto(2, 1)).rejects.toThrow()
  })
})

describe('reglas del formulario', () => {
  it('valida el texto y las fechas', () => {
    expect(textoSchema.safeParse(TEXTO).success).toBe(true)
    expect(textoSchema.safeParse({ ...TEXTO, cuerpo: ' ' }).success).toBe(false)
    expect(textoSchema.safeParse({ ...TEXTO, vigenciaDesde: '2027-02-01', vigenciaHasta: '2027-01-01' }).success).toBe(false)
  })

  it('lee el monto como se escribe en Ecuador', () => {
    expect([leerMonto(''), leerMonto('100'), leerMonto('1.234,50')]).toEqual([null, 100, 1234.5])
    expect([leerMonto('0'), leerMonto('1,2,3')]).toEqual([undefined, undefined])
  })

  it.each([
    [{ canales: [] }, 'al menos un canal'],
    [{ horaDesde: '08:00' }, 'las dos horas'],
    [{ horaDesde: '08:00', horaHasta: '08:00' }, 'iguales'],
    [{ montoMinimo: '0' }, 'mayor que cero'],
  ])('no guarda %j', (cambio, mensaje) => {
    const resultado = validarPreferencias({ ...FORM, ...cambio })
    expect('error' in resultado && resultado.error).toContain(mensaje)
  })

  it('envía la versión que se leyó, y nada si el servidor aún no la da', () => {
    expect(validarPreferencias(FORM, 'v1')).toMatchObject({ datos: { version: 'v1' } })
    const sinVersion = validarPreferencias(FORM, preferenciasSchema.parse(PREFERENCIAS).version)
    expect('datos' in sinVersion && 'version' in sinVersion.datos).toBe(false)
    expect(preferenciasSchema.parse({ ...PREFERENCIAS, version: 'v2' }).version).toBe('v2')
  })

  it('une las versiones en orden y sin repetir la vigente', () => {
    const { versiones } = plantillaDetalleSchema.parse(DETALLE)
    const [abierta, vigente] = versiones
    const reciente = { ...abierta, idVersion: 9, numero: 9 }
    const media = { ...abierta, idVersion: 4, numero: 4 }
    expect(unirVersiones([reciente, vigente], [media, abierta, { ...vigente }]).map((v) => v.numero)).toEqual([9, 4, 2, 1])
    // Se conserva el mismo objeto: la pantalla reconoce así la versión abierta
    expect(unirVersiones([reciente, vigente], [{ ...vigente }])[1]).toBe(vigente)
  })

  it('una baja nunca exige respaldo', () => {
    expect(validarPreferencias(FORM)).toEqual({ datos: { canales: ['SMS'], horaDesde: null, horaHasta: null, montoMinimo: null } })
    expect([exigeRespaldo('COMERCIAL', 'ALTA'), exigeRespaldo('COMERCIAL', 'BAJA'), exigeRespaldo('INFORMATIVO', 'ALTA')]).toEqual([true, false, false])
  })
})

describe('pantallas', () => {
  const pintar = (idioma: 'es' | 'en', nodo: React.ReactNode, detalle: unknown = DETALLE) => {
    const client = new QueryClient()
    client.setQueryData(['notificaciones', 'plantillas', 'catalogo'], CATALOGO)
    client.setQueryData(['notificaciones', 'plantillas'], [RESUMEN])
    client.setQueryData(['notificaciones', 'plantillas', 5], plantillaDetalleSchema.parse(detalle))
    client.setQueryData(['notificaciones', 'preferencias', 11], preferenciasSchema.parse(PREFERENCIAS))
    const html = renderToStaticMarkup(
      <MemoryRouter><TranslationScope.Provider value={idioma}><QueryClientProvider client={client}>{nodo}</QueryClientProvider></TranslationScope.Provider></MemoryRouter>,
    )
    client.clear()
    return html
  }

  it.each([['es', 'Plantillas de avisos', 'Enviar a aprobar'], ['en', 'Notice templates', 'Submit for approval']] as const)('plantillas en %s', (idioma, titulo, enviar) => {
    const html = pintar(idioma, <PlantillasAvisosPage />)
    for (const texto of [titulo, enviar, 'Falta el monto', 'Luis Dos']) expect(html).toContain(texto)
  })

  it('el auditor solo consulta y un borrador ajeno no se envía', () => {
    const ajeno = { ...DETALLE, versiones: [{ ...VERSION, esPropia: false }] }
    const html = pintar('es', <PlantillasAvisosPage />, ajeno)
    expect(html).toContain('Solo quien creó este borrador')
    expect(html).not.toContain('Enviar a aprobar')
    sesion.roles = ['AUDITOR']
    const consulta = pintar('es', <PlantillasAvisosPage />)
    for (const texto of ['Enviar a aprobar', 'Descartar versión']) expect(consulta).not.toContain(texto)
  })

  it.each([['es', 'Otra persona cambió estas preferencias', 'Cargar las actuales'], ['en', 'Someone else changed these preferences', 'Load the current ones']] as const)('un cambio ajeno se explica y ofrece cargar lo actual en %s', (idioma, mensaje, boton) => {
    const ajeno = new ApiError('Texto del servidor', 409, 'PREFERENCIAS_CAMBIADAS', [], 'traza-2183-abcdef')
    expect([cambiadasPorOtra(ajeno), cambiadasPorOtra(new ApiError('Otro', 409, 'OTRO'))]).toEqual([true, false])
    const html = pintar(idioma, <ErrorAlGuardar error={ajeno} cargando={false} onCargar={() => undefined} />)
    for (const texto of [mensaje, boton, 'traza-2183-abcdef']) expect(html).toContain(texto)
    const otro = pintar(idioma, <ErrorAlGuardar error={new ApiError('Texto del servidor', 500, 'OTRO', [], 'traza-2183-abcdef')} cargando={false} onCargar={() => undefined} />)
    for (const texto of ['Texto del servidor', 'traza-2183-abcdef']) expect(otro).toContain(texto)
    expect(otro).not.toContain(boton)
  })

  it('ofrece las versiones anteriores solo si las hay', () => {
    const boton = (detalle: unknown, idioma: 'es' | 'en' = 'es') => pintar(idioma, <PlantillasAvisosPage />, detalle)
    expect(boton({ ...DETALLE, antesDe: 2 })).toContain('Ver versiones anteriores')
    expect(boton({ ...DETALLE, antesDe: 2 }, 'en')).toContain('View earlier versions')
    expect(boton({ ...DETALLE, antesDe: null })).not.toContain('Ver versiones anteriores')
    // Un servidor que aún no pagina no manda el dato
    expect(boton(DETALLE)).not.toContain('Ver versiones anteriores')
  })

  it('ningún texto recibido se interpreta como HTML', () => {
    const malo = (campo: string) => `<img src=x onerror="${campo}">`
    const html = pintar('es', <PlantillasAvisosPage />, { ...DETALLE, versiones: [{ ...VERSION, asunto: malo('asunto'), cuerpo: malo('cuerpo'), motivoRechazo: malo('motivo'), creadoPor: malo('autor') }] })
    for (const campo of ['asunto', 'cuerpo', 'motivo', 'autor']) expect(html).toContain(`&lt;img src=x onerror=&quot;${campo}&quot;&gt;`)
    expect(html).not.toContain('<img')
    const fuentes = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(fuentes).length).toBeGreaterThan(4)
    for (const fuente of Object.values(fuentes)) expect(fuente).not.toMatch(/dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML/)
  })

  it.each([['es', 'Avisos que siempre se envían', 'Débito o retiro', 'El propio cliente'], ['en', 'Notices that are always sent', 'Debit or withdrawal', 'The client']] as const)('preferencias en %s', (idioma, titulo, evento, autoriza) => {
    const html = pintar(idioma, <PreferenciasCliente idCliente={11} />)
    for (const texto of [titulo, evento, 'value="100,00"', 'value="08:00"', 'Formulario 12', 'Promociones v1', autoriza]) expect(html).toContain(texto)
  })
})
