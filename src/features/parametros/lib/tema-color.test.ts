import { createElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/features/auth/store/auth.store'
import { entradaColorTemaSchema, temaInstitucionalSchema } from '@/features/parametros/api/parametros.contract'
import {
  aplicarTemaInstitucional,
  calcularPrimarioOscuro,
  calcularTextoSobrePrimario,
  calcularVarianteClara,
  calcularVarianteInk,
  COLOR_TEMA_DEFECTO,
  contrastRatio,
  esHexColor,
  hoyYYYYMMDD,
  limpiarTemaInstitucional,
} from '@/features/parametros/lib/tema-color'
import { ParametrosPage } from '@/features/parametros/pages/ParametrosPage'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuthStore: (selector: (s: ReturnType<typeof useAuthStore.getState>) => unknown) => selector(useAuthStore.getState()),
}))

function crearElementoFalso() {
  const props = new Map<string, string>()
  return {
    style: {
      setProperty: (k: string, v: string) => { props.set(k, v) },
      removeProperty: (k: string) => { props.delete(k); return '' },
      getPropertyValue: (k: string) => props.get(k) ?? '',
    },
  } as unknown as HTMLElement
}

afterEach(() => useAuthStore.getState().clearSession())

describe('tema de color institucional', () => {
  it('usa #660C6B como color por defecto y valida hex', () => {
    expect(COLOR_TEMA_DEFECTO).toBe('#660C6B')
    expect(esHexColor('#660C6B')).toBe(true)
    expect(esHexColor('#a1b2c3')).toBe(true)
    expect(esHexColor('#12345')).toBe(false)
    expect(esHexColor('660C6B')).toBe(false)
    expect(hoyYYYYMMDD()).toMatch(/^\d{8}$/)
  })

  it.each(['#660C6B', '#FF8F00', '#FFFF00', '#00E5FF', '#1D4ED8', '#000000'])(
    'calcula variante ink AA (>= 4.5) y variante clara AA para %s',
    (hex) => {
      const ink = calcularVarianteInk(hex)
      const clara = calcularVarianteClara(hex)
      expect(esHexColor(ink)).toBe(true)
      expect(esHexColor(clara)).toBe(true)
      expect(contrastRatio(ink, '#F8FAFC')).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(clara, '#18191B')).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each([
    '#660C6B', '#FF8F00', '#FFFF00', '#00E5FF', '#1D4ED8', '#000000', '#FFFFFF', '#0A2540', '#0F766E', '#B91C1C', '#777777',
  ])('en modo oscuro el primario de %s se distingue del fondo y su texto se lee', (hex) => {
    const primario = calcularPrimarioOscuro(hex)
    expect(esHexColor(primario)).toBe(true)
    for (const fondo of ['#111113', '#18191B', '#232427']) {
      expect(contrastRatio(primario, fondo)).toBeGreaterThanOrEqual(3)
    }
    expect(contrastRatio(primario, calcularTextoSobrePrimario(primario))).toBeGreaterThanOrEqual(4.5)
  })

  it('en modo oscuro no toca un color institucional que ya se distingue', () => {
    expect(calcularPrimarioOscuro('#FF8F00')).toBe('#FF8F00')
    expect(calcularPrimarioOscuro('#00E5FF')).toBe('#00E5FF')
  })

  it('elige texto legible sobre primario segun luminancia', () => {
    expect(calcularTextoSobrePrimario('#660C6B')).toBe('#FFFFFF')
    expect(calcularTextoSobrePrimario('#FF8F00')).toBe('#0F172A')
    expect(calcularTextoSobrePrimario('#FFE600')).toBe('#0F172A')
  })

  it('inyecta y limpia las variables --brand-* sobre el elemento raiz', () => {
    const el = crearElementoFalso()
    aplicarTemaInstitucional('#1D4ED8', el)
    expect(el.style.getPropertyValue('--brand-amber')).toBe('#1D4ED8')
    expect(esHexColor(el.style.getPropertyValue('--brand-amber-ink'))).toBe(true)
    expect(esHexColor(el.style.getPropertyValue('--brand-amber-light'))).toBe(true)
    expect(el.style.getPropertyValue('--brand-on-primary')).toBe('#FFFFFF')
    expect(el.style.getPropertyValue('--brand-amber-night')).toBe(calcularPrimarioOscuro('#1D4ED8'))
    expect(el.style.getPropertyValue('--brand-on-primary-night')).toBe('#FFFFFF')

    limpiarTemaInstitucional(el)
    expect(el.style.getPropertyValue('--brand-amber')).toBe('')
    expect(el.style.getPropertyValue('--brand-amber-ink')).toBe('')
    expect(el.style.getPropertyValue('--brand-amber-light')).toBe('')
    expect(el.style.getPropertyValue('--brand-on-primary')).toBe('')
    expect(el.style.getPropertyValue('--brand-amber-night')).toBe('')
    expect(el.style.getPropertyValue('--brand-on-primary-night')).toBe('')
  })

  it('valida los contratos de GET /parametros/tema y POST valor YYYYMMDD', () => {
    expect(temaInstitucionalSchema.safeParse({ colorTema: '#660C6B', origen: 'DEFECTO' }).success).toBe(true)
    expect(temaInstitucionalSchema.safeParse({ colorTema: '#1D4ED8', origen: 'PARAMETRO' }).success).toBe(true)
    expect(temaInstitucionalSchema.safeParse({ colorTema: 'morado', origen: 'DEFECTO' }).success).toBe(false)

    expect(entradaColorTemaSchema.safeParse({ valor: '#660C6B', vigenciaDesde: '20261218' }).success).toBe(true)
    expect(entradaColorTemaSchema.safeParse({ valor: '#660C6B', vigenciaDesde: '2026-12-18' }).success).toBe(false)
    expect(entradaColorTemaSchema.safeParse({ valor: 'azul', vigenciaDesde: '20261218' }).success).toBe(false)
  })

  it('muestra el selector de color solo para ADMIN y no en modo auditoria', () => {
    const renderizar = (roles: string[], auditoria = false) => {
      useAuthStore.getState().setSession({
        idUsuario: 'u1',
        nombre: 'Usuario Prueba',
        email: 'u@example.invalid',
        idOrganizacion: 'org1',
        roles,
        permisos: [],
        idAgencia: '001',
      })
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      return renderToStaticMarkup(
        createElement(
          QueryClientProvider,
          { client },
          createElement(MemoryRouter, null, createElement(ParametrosPage, { auditoria })),
        ),
      )
    }

    const adminHtml = renderizar(['ADMIN'])
    expect(adminHtml).toContain('Color institucional')
    expect(adminHtml).toContain('type="color"')

    expect(renderizar(['SUPERVISOR'])).not.toContain('Color institucional')
    expect(renderizar(['ASESOR'])).not.toContain('Color institucional')
    expect(renderizar(['ADMIN'], true)).not.toContain('Color institucional')
  })
})
