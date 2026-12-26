import { describe, expect, it, vi } from 'vitest'
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
import { getVisibleSections } from '@/app/navigation/navigation'
import { buildLoginUrl } from '@/features/auth/api/auth.api'
import { getAccessProfile } from '@/features/auth/lib/access'
import { permiteModulo } from '@/features/auth/lib/modulos'

const menu = (modulos?: string[], autorizacion?: Parameters<typeof getVisibleSections>[6]) =>
  getVisibleSections(getAccessProfile(['ADMIN']), ['ADMIN'], [], undefined, undefined, {}, autorizacion, modulos)
    .flatMap((seccion) => seccion.items.map((item) => item.to))

describe('módulos contratados', () => {
  it('sin el dato en la sesión no oculta nada; con lista vacía solo queda lo base', () => {
    expect(permiteModulo('/caja', undefined)).toBe(true)
    expect(menu()).toContain('/caja/cajas-fisicas')
    expect(menu([])).not.toContain('/caja/cajas-fisicas')
    expect(menu([])).toContain('/usuarios')
  })

  it('bloquea la URL aunque cambien mayúsculas o barra final, sin confundir prefijos', () => {
    for (const ruta of ['/caja', '/CAJA/', '/caja/retiros?x=1', '/atm-simulador', '/cajeros', '/solicitar-tarjeta']) {
      expect(permiteModulo(ruta, ['clientes']), ruta).toBe(false)
    }
    for (const ruta of ['/', '/clientes-busqueda/5', '/caja/tipos-movimiento', '/catalogos', '/plataforma/entidades']) {
      expect(permiteModulo(ruta, ['clientes']), ruta).toBe(true)
    }
  })

  it('manda sobre el rol ADMIN y sobre los accesos por función', () => {
    expect(menu(['clientes'])).not.toContain('/cuentas')
    const autorizacion = { version: 'a'.repeat(64), activa: true as const, funciones: ['cuentas.consultar'], rutas: [] }
    expect(menu(undefined, autorizacion)).toContain('/cuentas')
    expect(menu(['clientes'], autorizacion)).not.toContain('/cuentas')
  })

  it('el login sin destino concreto termina en la elección de espacio; con destino, lo respeta', () => {
    expect(buildLoginUrl()).toBe('/api/v1/auth/login?return_to=%2Felegir-espacio')
    expect(buildLoginUrl('/')).toBe('/api/v1/auth/login?return_to=%2Felegir-espacio')
    expect(buildLoginUrl('/cuentas')).toBe('/api/v1/auth/login?return_to=%2Fcuentas')
  })
})
