import type { ReactNode } from 'react'
import { matchRoutes, type RouteObject } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  // Sin navegador: interesan las rutas declaradas, no el historial
  createBrowserRouter: (rutas: RouteObject[]) => rutas,
}))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { NAV_SECTIONS } from '@/app/navigation/navigation'
import { ErrorDePantalla, PaginaNoEncontrada } from '@/app/router/pantallas'
import { router } from '@/app/router/router'

const rutas = router as unknown as RouteObject[]
const tipo = (elemento: ReactNode) => (elemento as { type?: unknown } | undefined)?.type
const coincidencias = (ruta: string) => matchRoutes(rutas, ruta) ?? []
const destino = (ruta: string) => coincidencias(ruta).at(-1)?.route

describe('rutas de la aplicación', () => {
  it('cada opción del menú lleva a una pantalla que existe', () => {
    const enlaces = NAV_SECTIONS.flatMap((seccion) => seccion.items.map((item) => item.to))
    expect(enlaces.length).toBeGreaterThan(20)
    expect(enlaces.filter((ruta) => destino(ruta)?.path === '*')).toEqual([])
  })

  it('una dirección desconocida se dice, en lugar de llevar al inicio en silencio', () => {
    expect(tipo(destino('/no-existe')?.element)).toBe(PaginaNoEncontrada)
    expect(tipo(destino('/cuentas/12/otra-cosa')?.element)).toBe(PaginaNoEncontrada)
  })

  it('los enlaces guardados del módulo retirado siguen volviendo al inicio', () => {
    expect(destino('/interbancarias/recibidas/lotes/456')?.path).toBe('/interbancarias/*')
  })

  it.each(['/login', '/', '/caja', '/atm-simulador', '/no-existe'])('el fallo de una pantalla en %s tiene su aviso', (ruta) => {
    expect(coincidencias(ruta).some(({ route }) => tipo(route.errorElement) === ErrorDePantalla)).toBe(true)
  })
})
