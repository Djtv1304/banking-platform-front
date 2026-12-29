import { createElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MAX_ATAJOS, type MeResponse } from '@/features/auth'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { atajosEntradaSchema, CLAVE_ATAJO_RE } from '@/features/auth/api/auth.contract'
import { StaffHome } from '@/features/dashboard/components/StaffHome'
import {
  DEFAULT_ATAJOS_COUNT,
  filtrarAtajosDisponibles,
  moverAtajo,
  QUICK_ACTIONS,
  resolverAtajosVisibles,
} from '@/features/dashboard/lib/atajos'
import { accionesPermitidas } from '@/shared/lib'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/aprobaciones', () => ({ PendientesInicio: () => null }))
vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuthStore: (selector: (s: ReturnType<typeof useAuthStore.getState>) => unknown) => selector(useAuthStore.getState()),
  usePermisos: () => {
    const user = useAuthStore.getState().user
    return user ? accionesPermitidas(user.roles, user.permisos) : []
  },
}))

const baseUsuario = (overrides: Partial<MeResponse> = {}): MeResponse => ({
  idUsuario: 'u_test',
  nombre: 'Ana López',
  email: 'ana@example.invalid',
  idOrganizacion: 'org_1',
  roles: ['ASESOR'],
  permisos: [],
  idAgencia: '001',
  ...overrides,
})

afterEach(() => useAuthStore.getState().clearSession())

describe('catalogo y personalizacion de atajos', () => {
  it('todas las claves del catalogo cumplen el patron y no hay duplicados', () => {
    const claves = QUICK_ACTIONS.map((a) => a.clave)
    const rutas = QUICK_ACTIONS.map((a) => a.to)
    for (const clave of claves) {
      expect(CLAVE_ATAJO_RE.test(clave)).toBe(true)
    }
    expect(new Set(claves).size).toBe(claves.length)
    expect(new Set(rutas).size).toBe(rutas.length)
    expect(QUICK_ACTIONS.length).toBeGreaterThan(3)
  })

  it('filtra acciones segun rol, permiso y seccion', () => {
    const asesorConPermisos = baseUsuario({ roles: ['ASESOR'], permisos: [] })
    const permisosAsesor = accionesPermitidas(asesorConPermisos.roles, asesorConPermisos.permisos)
    const clavesAsesor = filtrarAtajosDisponibles(asesorConPermisos, permisosAsesor).map((a) => a.clave)
    expect(clavesAsesor).toContain('registrar-cliente')
    expect(clavesAsesor).toContain('buscar-cliente')
    expect(clavesAsesor).toContain('abrir-cuenta')
    expect(clavesAsesor).not.toContain('usuarios')
    expect(clavesAsesor).not.toContain('mi-ventanilla')

    const cajero = baseUsuario({ roles: ['CAJERO'], permisos: ['cre-pago'] })
    const permisosCajero = accionesPermitidas(cajero.roles, cajero.permisos)
    const clavesCajero = filtrarAtajosDisponibles(cajero, permisosCajero).map((a) => a.clave)
    expect(clavesCajero).toContain('mi-ventanilla')
    expect(clavesCajero).toContain('caja-depositos')
    expect(clavesCajero).toContain('cobros-credito')
    expect(clavesCajero).not.toContain('registrar-cliente')
  })

  it('usa los primeros 3 items visibles como default cuando atajos esta vacio', () => {
    const admin = baseUsuario({ roles: ['ADMIN'], permisos: [] })
    const disponibles = filtrarAtajosDisponibles(admin, accionesPermitidas(admin.roles, admin.permisos))
    expect(resolverAtajosVisibles(disponibles, undefined).map((a) => a.clave)).toEqual(
      disponibles.slice(0, DEFAULT_ATAJOS_COUNT).map((a) => a.clave),
    )
    expect(resolverAtajosVisibles(disponibles, []).map((a) => a.clave)).toEqual(
      disponibles.slice(0, DEFAULT_ATAJOS_COUNT).map((a) => a.clave),
    )
  })

  it('respeta el orden personalizado, ignora claves no autorizadas y limita a 12', () => {
    const admin = baseUsuario({ roles: ['ADMIN'], permisos: [] })
    const disponibles = filtrarAtajosDisponibles(admin, accionesPermitidas(admin.roles, admin.permisos))
    const resueltas = resolverAtajosVisibles(disponibles, ['reportes', 'inexistente', 'parametros', 'reportes'])
    expect(resueltas.map((a) => a.clave)).toEqual(['reportes', 'parametros'])

    const demasiadas = disponibles.slice(0, 15).map((a) => a.clave)
    expect(resolverAtajosVisibles(disponibles, demasiadas).length).toBeLessThanOrEqual(MAX_ATAJOS)
  })

  it('reordena atajos con subir/bajar respetando los limites', () => {
    expect(moverAtajo(['a', 'b', 'c'], 1, 'subir')).toEqual(['b', 'a', 'c'])
    expect(moverAtajo(['a', 'b', 'c'], 1, 'bajar')).toEqual(['a', 'c', 'b'])
    expect(moverAtajo(['a', 'b', 'c'], 0, 'subir')).toEqual(['a', 'b', 'c'])
    expect(moverAtajo(['a', 'b', 'c'], 2, 'bajar')).toEqual(['a', 'b', 'c'])
  })

  it('valida el payload de PUT /auth/atajos segun contrato backend', () => {
    expect(atajosEntradaSchema.safeParse({ atajos: ['buscar-cliente', 'reportes'] }).success).toBe(true)
    expect(atajosEntradaSchema.safeParse({ atajos: ['duplicado', 'duplicado'] }).success).toBe(false)
    expect(atajosEntradaSchema.safeParse({ atajos: ['clave invalida'] }).success).toBe(false)
    expect(
      atajosEntradaSchema.safeParse({ atajos: Array.from({ length: 13 }, (_, i) => `item_${i}`) }).success,
    ).toBe(false)
  })

  it('StaffHome renderiza el boton Personalizar accesos y respeta el orden en cache', () => {
    const usuario = baseUsuario({ roles: ['ADMIN'], permisos: [] })
    useAuthStore.getState().setSession(usuario)
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
    client.setQueryData(['auth', 'atajos', usuario.idUsuario], ['reportes', 'parametros'])

    const html = renderToStaticMarkup(
      createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null, createElement(StaffHome))),
    )
    expect(html).toContain('Personalizar accesos')
    expect(html.indexOf('href="/reportes"')).toBeGreaterThan(-1)
    expect(html.indexOf('href="/parametros"')).toBeGreaterThan(html.indexOf('href="/reportes"'))
    expect(html).not.toContain('href="/registrar-cliente"')
  })
})

describe('PAR-I06 · atajos de quien reemplaza', () => {
  it('suma solo la bandeja delegada', () => {
    const user = { idUsuario: 'u', nombre: 'Asesor', email: 'a@b.ec', roles: ['ASESOR'], permisos: [] } as unknown as Parameters<typeof filtrarAtajosDisponibles>[0]
    const claves = (delegadas: string[]) => filtrarAtajosDisponibles(user, [], new Set(delegadas)).map((a) => a.clave)
    expect(claves([])).not.toContain('caja-cierres')
    expect(claves(['caja.cuadre.autorizar'])).toContain('caja-cierres')
    expect(claves(['caja.cuadre.autorizar'])).not.toContain('caja-dotaciones')
  })
})
