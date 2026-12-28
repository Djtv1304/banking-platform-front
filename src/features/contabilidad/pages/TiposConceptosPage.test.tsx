import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { funcionesDeRuta } from '@/app/router/funciones-ruta'
import { TiposConceptosPage } from '@/features/contabilidad/pages/TiposConceptosPage'
import type { ColumnaTabla } from '@/shared/ui'

const estado = vi.hoisted(() => ({ roles: ['CONTADOR'], sinFuncion: false, plataforma: true }))

vi.mock('@/features/auth', () => ({
  hasAnyRole: (roles: string[], permitidos: readonly string[]) => roles.some((rol) => permitidos.includes(rol)),
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { roles: estado.roles, administradorPlataforma: estado.plataforma } }),
  usePuedeFuncion: (_: string, anterior: boolean) => anterior && !estado.sinFuncion,
}))

vi.mock('@/features/contabilidad/hooks/useTiposConceptos', () => {
  const tipo = { descripcion: 'Descripción', modulo: 'Caja', requiereAprobacion: false, estado: 'Activo' }
  const consulta = (data: unknown) => ({ data, isPending: false, error: null, refetch: vi.fn() })
  const mutacion = () => ({ mutate: vi.fn(), isPending: false })
  return {
    useTiposAsiento: () =>
      consulta([
        { ...tipo, idTipoAsiento: 1, codigo: 'CAJA_DEPOSITO', nombre: 'Depósito', esManual: false, tienePlantillaVigente: true },
        { ...tipo, idTipoAsiento: 2, codigo: 'MANUAL_AJUSTE', nombre: 'Ajuste', esManual: true, requiereAprobacion: true, tienePlantillaVigente: false },
      ]),
    useConceptos: () => consulta([{ idConceptoContable: 7, codigo: 'PAGO_SERVICIOS', detalle: 'Pago de servicios', estado: 'Activo', tieneAsientos: true }]),
    useEditarTipoAsiento: mutacion,
    useCrearConcepto: mutacion,
    useEditarConcepto: mutacion,
  }
})

vi.mock('@/shared/ui', () => {
  const Caja = ({ children }: { children?: ReactNode }) => <div>{children}</div>
  return {
    Aviso: Caja, Dialog: () => null, DialogContent: Caja, DialogDescription: Caja, DialogFooter: Caja, DialogHeader: Caja, DialogTitle: Caja,
    DialogoConfirmacion: () => null, Input: () => <input />, InsigniaEstado: Caja, Label: Caja, Textarea: () => <textarea />,
    Button: ({ children, 'aria-label': etiqueta }: ComponentProps<'button'>) => <button aria-label={etiqueta}>{children}</button>,
    TablaPaginada: <T,>({ columnas, filas, claveFila }: { columnas: ColumnaTabla<T>[]; filas: T[]; claveFila: (fila: T) => number }) => (
      <table><tbody>{filas.map((fila) => <tr key={claveFila(fila)}>{columnas.map((c) => <td key={c.id}>{c.celda(fila)}</td>)}</tr>)}</tbody></table>
    ),
  }
})

const html = () => renderToStaticMarkup(<TiposConceptosPage />)

describe('TiposConceptosPage (E2-04)', () => {
  beforeEach(() => {
    estado.roles = ['CONTADOR']
    estado.sinFuncion = false
    estado.plataforma = true
  })

  it('no ofrece desactivar un tipo automático con plantilla vigente', () => {
    expect(html()).toContain('Con plantilla vigente')
    expect(html()).not.toContain('aria-label="Desactivar Depósito"')
    expect(html()).toContain('aria-label="Desactivar Ajuste"')
  })

  it('sin la concesión de plataforma no edita tipos de asiento, pero sí conceptos', () => {
    estado.plataforma = false
    expect(html()).not.toContain('aria-label="Desactivar Ajuste"')
    expect(html()).not.toContain('aria-label="Editar Ajuste"')
    expect(html()).toContain('Nuevo concepto')
    expect(html()).toContain('aria-label="Desactivar PAGO_SERVICIOS"')
  })

  it('deja crear conceptos, pero no tipos de asiento', () => {
    expect(html()).toContain('Nuevo concepto')
    expect(html()).not.toMatch(/Nuevo tipo/i)
  })

  it('un concepto con asientos se desactiva y no se elimina', () => {
    expect(html()).toContain('aria-label="Desactivar PAGO_SERVICIOS"')
    expect(html()).not.toContain('Eliminar')
  })

  it('el AUDITOR, o quien no tiene la función, solo consulta', () => {
    estado.roles = ['AUDITOR']
    expect(html()).toContain('PAGO_SERVICIOS')
    expect(html()).not.toContain('<button')
    estado.roles = ['CONTADOR']
    estado.sinFuncion = true
    expect(html()).not.toContain('<button')
  })

  it('la ruta exige la función de consulta', () => {
    expect(funcionesDeRuta('/contabilidad/tipos-conceptos')).toEqual(['contabilidad.tiposConceptos.consultar'])
  })
})
