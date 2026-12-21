import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import type { CierrePendiente } from '@/features/contabilidad/api/cierre-diario.contract'
import { CierreDiario } from '@/features/contabilidad/components/CierreDiario'

const estado = vi.hoisted(() => ({
  roles: ['CONTADOR'] as string[] | undefined,
  /** Funciones negadas aunque el rol las tenga */
  sinFuncion: [] as string[],
  consulta: {} as Record<string, unknown>,
}))

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (s: { user: { roles?: string[] } }) => unknown) => selector({ user: { roles: estado.roles } }),
  usePuedeFuncion: (funcion: string, anterior: boolean) => anterior && !estado.sinFuncion.includes(funcion),
}))

vi.mock('@/features/contabilidad/hooks/useCierreDiario', () => ({
  useCierrePendiente: () => estado.consulta,
  useCerrarDia: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock('@/shared/ui', () => ({
  Aviso: ({ tono = 'info', children }: { tono?: string; children: ReactNode }) => <div data-tono={tono}>{children}</div>,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Cargando: ({ texto }: { texto: string }) => <p>{texto}</p>,
  DialogoConfirmacion: () => null,
  InsigniaEstado: ({ tono, children }: { tono: string; children: ReactNode }) => <span data-tono={tono}>{children}</span>,
}))

const pendiente = (cambios: Partial<CierrePendiente> = {}): CierrePendiente => ({
  fecha: '2026-11-30',
  idFechaContable: 10,
  primerCierre: false,
  ultimoCerrado: '2026-11-27',
  puedeCerrar: true,
  pasos: [
    { codigo: 'JORNADAS_ABIERTAS', nombre: 'Jornadas de caja cerradas', estado: 'OK', cantidad: 0, detalle: 'Sin jornadas abiertas.' },
    { codigo: 'RETENIDOS', nombre: 'Valores retenidos', estado: 'NO_DISPONIBLE', cantidad: null, detalle: 'La vista no existe en esta base.' },
  ],
  ...cambios,
})

const consulta = (data: CierrePendiente) => ({ isPending: false, isError: false, data, error: null, refetch: () => undefined })
const html = () => renderToStaticMarkup(<CierreDiario />)

describe('CierreDiario', () => {
  beforeEach(() => {
    estado.roles = ['CONTADOR']
    estado.sinFuncion = []
    estado.consulta = consulta(pendiente())
  })

  it('explica la restricción sin mostrar acciones ni datos del cierre', () => {
    estado.roles = ['AUDITOR']
    expect(html()).toContain('No tienes permiso para consultar el cierre diario')
    expect(html()).not.toContain('<button')
    estado.roles = ['SUPERVISOR']
    estado.sinFuncion = ['contabilidad.cierre.consultar']
    expect(html()).toContain('No tienes permiso para consultar el cierre diario')
    expect(html()).not.toContain('<button')
  })

  it('muestra el día por cerrar, las verificaciones y el botón', () => {
    const salida = html()
    expect(salida).toContain('Cierre diario')
    expect(salida).toContain('30 de noviembre de 2026')
    expect(salida).toContain('Último día cerrado: viernes, 27 de noviembre de 2026.')
    expect(salida).toContain('Jornadas de caja cerradas')
    expect(salida).toContain('<span data-tono="exito">Correcto</span>')
    expect(salida).toContain('<span data-tono="neutro">No disponible</span>')
    expect(salida).toMatch(/<button[^>]*>.*Cerrar día<\/button>/)
    expect(salida).not.toMatch(/<button[^>]*disabled/)
  })

  it('un paso fallido bloquea el botón y lo explica', () => {
    estado.consulta = consulta(
      pendiente({
        puedeCerrar: false,
        pasos: [{ codigo: 'CUADRE_DEL_DIA', nombre: 'Cuadre del día', estado: 'FALLIDO', cantidad: 1, detalle: 'Débitos y créditos no cuadran.' }],
      }),
    )
    const salida = html()
    expect(salida).toContain('<span data-tono="peligro">Bloquea</span>')
    expect(salida).toContain('Resuelve las verificaciones que bloquean')
    expect(salida).toMatch(/<button[^>]*disabled/)
  })

  it('sin la función de cerrar solo se consulta', () => {
    estado.sinFuncion = ['contabilidad.cierre.cerrar']
    expect(html()).not.toContain('Cerrar día')
  })

  it('avisa si no hay días por cerrar, del primer cierre y de un error', () => {
    estado.consulta = consulta(pendiente({ fecha: null, idFechaContable: null, puedeCerrar: false, pasos: [] }))
    expect(html()).toContain('No hay días por cerrar.')
    estado.consulta = consulta(pendiente({ primerCierre: true, ultimoCerrado: null }))
    expect(html()).toContain('Es el primer cierre')
    estado.consulta = { isPending: false, isError: true, data: undefined, error: new ApiError('x', 403, 'SIN_PERMISO'), refetch: () => undefined }
    expect(html()).toContain('Tu rol no tiene acceso al cierre diario.')
  })
})
