import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { AccionesCuenta } from '@/features/contabilidad/components/AccionesCuenta'
import type { NodoCuenta } from '@/features/contabilidad/lib/arbol'

vi.mock('@/shared/ui', () => ({
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
}))

const nodo = (codigoCuenta: string, saldo = 0): NodoCuenta => ({
  cuenta: {
    idCuentaContable: 1,
    codigoCuenta,
    nombreCuenta: 'Cuenta',
    naturaleza: 'ACREEDORA',
    tipoCuenta: 'PASIVO',
    idCuentaSuperior: null,
    esImputable: true,
    saldo,
    estado: 'Activo',
  },
  nivel: 3,
  idPadre: null,
  hijos: [],
})

const html = (n: NodoCuenta) => renderToStaticMarkup(<AccionesCuenta nodo={n} onAccion={vi.fn()} />)
const deshabilitados = (salida: string) => salida.match(/disabled=""/g)?.length ?? 0

describe('AccionesCuenta', () => {
  it('en un nivel del regulador solo deja crear subcuentas y explica el motivo', () => {
    const salida = html(nodo('210140'))
    expect(deshabilitados(salida)).toBe(3)
    expect(salida).toContain('catálogo del regulador')
    expect(salida).toContain('aria-describedby="accion-nombre-motivo"')
  })

  it('una cuenta de 6 dígitos sin saldo deja crear subcuentas', () => {
    const salida = html(nodo('210140'))
    expect(salida).not.toContain('accion-subcuenta-motivo')
  })

  it('el auxiliar de ocho admite subcuentas y el de diez muestra el límite', () => {
    expect(deshabilitados(html(nodo('21014001')))).toBe(0)
    const salida = html(nodo('2101400101'))
    expect(deshabilitados(salida)).toBe(1)
    expect(salida).toContain('aria-describedby="accion-subcuenta-motivo"')
    expect(salida).toContain('auxiliar de mayor longitud habilitado')
  })

  it('bajo una cuenta de 4 dígitos con subcuentas del regulador sigue bloqueado', () => {
    const conHijas = { ...nodo('2101'), hijos: [nodo('210110')] }
    const salida = html(conHijas)
    expect(salida).toContain('aria-describedby="accion-subcuenta-motivo"')
    expect(salida).toContain('Debajo de este nivel solo van cuentas del catálogo del regulador')
  })

  it('una cuenta de 4 dígitos del último nivel (2105) admite subcuentas (E3-05, CUC)', () => {
    expect(html(nodo('2105'))).not.toContain('aria-describedby="accion-subcuenta-motivo"')
  })

  it('una cuenta de 6 dígitos con saldo no deja crear subcuentas ni cambiar nada', () => {
    const salida = html(nodo('210135', 50))
    expect(deshabilitados(salida)).toBe(4)
    expect(salida).toContain('no se divide en subcuentas')
  })
})
