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
import { pagina, PaginaSinDescargar } from '@/app/router/pagina'
import { ErrorDePantalla, PaginaNoEncontrada } from '@/app/router/pantallas'
import { router } from '@/app/router/router'

const rutas = router as unknown as RouteObject[]
const tipo = (elemento: ReactNode) => (elemento as { type?: unknown } | undefined)?.type
const coincidencias = (ruta: string) => matchRoutes(rutas, ruta) ?? []
const destino = (ruta: string) => coincidencias(ruta).at(-1)?.route
const todas = (lista: RouteObject[]): RouteObject[] => lista.flatMap((ruta) => [ruta, ...todas(ruta.children ?? [])])
const bajar = ({ lazy }: Pick<RouteObject, 'lazy'>) => (typeof lazy === 'object' ? lazy.element?.() : undefined)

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

  it('Consejos y representantes solo abre a quien puede consultar', () => {
    const permitidos = coincidencias('/organizacion/consejos').flatMap(({ route }) => (route.element as { props?: { allowed?: string[] } } | undefined)?.props?.allowed ?? [])
    expect(permitidos).toEqual(['ADMIN', 'SUPERVISOR', 'AUDITOR'])
  })

  it.each(['/login', '/', '/caja', '/atm-simulador', '/no-existe'])('el fallo de una pantalla en %s tiene su aviso', (ruta) => {
    expect(coincidencias(ruta).some(({ route }) => tipo(route.errorElement) === ErrorDePantalla)).toBe(true)
  })
})

describe('pantallas que se bajan con su módulo', () => {
  const diferidas = todas(rutas).filter((ruta) => ruta.lazy)

  it('cada ruta diferida trae su pantalla', { timeout: 30_000 }, async () => {
    expect(diferidas.length).toBeGreaterThan(60)
    const sinPantalla = await Promise.all(diferidas.map(async (ruta) => (typeof tipo(await bajar(ruta)) === 'function' ? [] : [ruta.path])))
    expect(sinPantalla.flat()).toEqual([])
  })

  it('el ingreso y el inicio van con el arranque', () => {
    expect(destino('/login')?.element).toBeDefined()
    expect(destino('/')?.element).toBeDefined()
  })

  it('si el módulo no se puede bajar, el error lo dice', async () => {
    const causa = new TypeError('Failed to fetch dynamically imported module')
    const fallo = bajar(pagina(() => Promise.reject(causa), () => null))
    await expect(fallo).rejects.toBeInstanceOf(PaginaSinDescargar)
    await expect(fallo).rejects.toMatchObject({ cause: causa })
  })

  it('nada las devuelve al arranque ni depende de importarse sólo por su efecto', () => {
    const fuentes = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/main.tsx'], { query: '?raw', import: 'default', eager: true })
    const infractores = Object.entries(fuentes)
      .filter(([, texto]) => /from ['"]@\/features\/[\w-]+\/paginas['"]|^\s*import ['"]/m.test(texto))
      .map(([archivo]) => archivo)
    expect(Object.keys(fuentes).length).toBeGreaterThan(500)
    expect(infractores).toEqual([])
  })
})
