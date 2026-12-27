import { afterEach, describe, expect, it, vi } from 'vitest'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

import { autenticar, enmascararPan, ErrorCanal, mensajeCanal, nuevoRegistroUnico } from '@/features/atm/simulador/canal'
import { accionesPermitidas, hasPermission, PERMISOS } from '@/shared/lib/permisos'
import { SimuladorAtmPage } from '@/features/atm/simulador/SimuladorAtmPage'

afterEach(() => vi.unstubAllGlobals())

describe('canal ATM del simulador', () => {
  it('genera claves de operación de 12 caracteres alfanuméricos distintas', () => {
    const a = nuevoRegistroUnico()
    expect(a).toMatch(/^[A-Za-z0-9]{12}$/)
    expect(nuevoRegistroUnico()).not.toBe(a)
  })

  it('enmascara el PAN dejando solo los últimos 4 dígitos', () => {
    expect(enmascararPan('5000001234567896')).toBe('•••• •••• •••• 7896')
    expect(enmascararPan('5000001234567896')).not.toContain('500000')
  })

  it('traduce los errores del canal a mensajes en español', () => {
    expect(mensajeCanal(new ErrorCanal('x', 401, 'PIN_INCORRECTO'))).toMatch(/PIN incorrecto/)
    expect(mensajeCanal(new ErrorCanal('x', 422, 'FONDOS_INSUFICIENTES'))).toMatch(/Fondos insuficientes/)
    expect(mensajeCanal(new ErrorCanal('x', 409, 'ATM_SIN_EFECTIVO'))).toMatch(/efectivo/)
  })

  it('envía la credencial por cabecera, sin cookies ni query, y valida la respuesta', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ sessionToken: 't', expiresIn: 300, titular: 'Ana', cuentas: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const s = await autenticar({ codigoATM: 'ATM00001', credencial: 'cred' }, '5000001234567896', { encryptedPinBlock: 'a'.repeat(32), keyReference: 'K' })
    expect(s.titular).toBe('Ana')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/v1/atm/auth')
    expect(init.credentials).toBe('omit')
    expect((init.headers as Record<string, string>)['X-ATM-Credential']).toBe('cred')
  })

  it('un error 4xx conserva su código para decidir qué mostrar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ codigo: 'PIN_BLOQUEADO', detail: 'bloqueada' }), { status: 423 })))
    await expect(autenticar({ codigoATM: 'ATM00001', credencial: 'c' }, '5000001234567896', { encryptedPinBlock: 'a'.repeat(32), keyReference: 'K' })).rejects.toMatchObject({ status: 423, codigo: 'PIN_BLOQUEADO' })
  })
})

describe('SimuladorAtmPage', () => {
  it('muestra el aviso de pruebas y la pantalla de tarjeta con datos sensibles ocultos, sin guardar nada', () => {
    const html = renderToStaticMarkup(<MemoryRouter><SimuladorAtmPage /></MemoryRouter>)
    expect(html).toContain('Entorno de pruebas')
    expect(html).toContain('Insertar tarjeta')
    expect(html).toMatch(/type="password"[^>]*inputMode="numeric"|inputMode="numeric"[^>]*type="password"/)
    expect(html).toContain('autoComplete="off"')
  })
})

describe('acceso al simulador', () => {
  it('lo ven quienes operan o administran ATM; el cajero no', () => {
    expect(hasPermission(accionesPermitidas([], ['atm-operar']), PERMISOS.atmSimular)).toBe(true)
    expect(hasPermission(accionesPermitidas([], ['atm-administrar']), PERMISOS.atmSimular)).toBe(true)
    expect(hasPermission(accionesPermitidas([], ['atm-consultar']), PERMISOS.atmSimular)).toBe(false)
    expect(hasPermission(accionesPermitidas([], []), PERMISOS.atmSimular)).toBe(false)
  })
})

it('muestra las etiquetas en inglés con el ámbito de idioma de la aplicación', () => {
  const output = renderToStaticMarkup(<TranslationScope.Provider value="en"><MemoryRouter><SimuladorAtmPage /></MemoryRouter></TranslationScope.Provider>)
  expect(output).toContain('ATM simulator')
  expect(output).toContain('Terminal credential')
  expect(output).toContain('Insert your card')
  expect(output).toContain('Card number (test)')
})
