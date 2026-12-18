import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import type { CierreMensual as DatosCierre } from '@/features/contabilidad/api/cierre-mensual.contract'
import { CierreMensual } from '@/features/contabilidad/components/CierreMensual'
import type { Mes } from '@/features/contabilidad/lib/mes-contable'

const estado = vi.hoisted(() => ({
  roles: ['CONTADOR'] as string[] | undefined,
  sinFuncion: [] as string[],
  consulta: {} as Record<string, unknown>,
  solicitud: { isError: false, error: null } as Record<string, unknown>,
  mesPedido: null as unknown,
}))

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (s: { user: { roles?: string[] } }) => unknown) => selector({ user: { roles: estado.roles } }),
  usePuedeFuncion: (funcion: string, anterior: boolean) => anterior && !estado.sinFuncion.includes(funcion),
}))

vi.mock('@/features/contabilidad/hooks/useCierreMensual', () => ({
  useCierreMensual: (mes: Mes) => {
    estado.mesPedido = mes
    return estado.consulta
  },
  useSolicitarCierreMensual: () => ({ mutate: vi.fn(), isPending: false, ...estado.solicitud }),
}))

/* Tiene sus propias pruebas */
vi.mock('@/features/contabilidad/components/SeguroDepositos', () => ({ SeguroDepositos: () => null }))

vi.mock('@/shared/ui', () => ({
  Aviso: ({ tono = 'info', children }: { tono?: string; children: ReactNode }) => <div data-tono={tono}>{children}</div>,
  AvisoRequiereAprobacion: ({ idSolicitud }: { idSolicitud: number }) => <p>Solicitud #{idSolicitud}</p>,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Cargando: ({ texto }: { texto: string }) => <p>{texto}</p>,
  DialogoConfirmacion: () => null,
  InsigniaEstado: ({ tono, children }: { tono: string; children: ReactNode }) => <span data-tono={tono}>{children}</span>,
}))

const datos = (cambios: Partial<DatosCierre> = {}): DatosCierre => ({
  anio: 2026,
  mes: 11,
  estado: 'ABIERTO',
  fechaCierre: null,
  puedeSolicitar: true,
  pasos: [{ codigo: 'DIAS_SIN_CERRAR', nombre: 'Días contables cerrados', estado: 'OK', cantidad: 0, detalle: 'Todos cerrados.' }],
  solicitud: null,
  ...cambios,
})

const consulta = (data: DatosCierre) => ({ isPending: false, isError: false, data, error: null, refetch: () => undefined })
const falla = (error: ApiError) => ({ isPending: false, isError: true, data: undefined, error, refetch: () => undefined })
const html = (fecha = '2026-12-14') => renderToStaticMarkup(<CierreMensual fechaContable={fecha} />)
const boton = (salida: string) => /<button[^>]*>(?:(?!<\/button>).)*Solicitar cierre<\/button>/.exec(salida)?.[0]

describe('CierreMensual', () => {
  beforeEach(() => {
    estado.roles = ['CONTADOR']
    estado.sinFuncion = []
    estado.solicitud = { isError: false, error: null }
    estado.consulta = consulta(datos())
  })

  it('explica la restricción sin mostrar acciones ni datos del cierre', () => {
    estado.roles = ['AUDITOR']
    expect(html()).toContain('No tienes permiso para consultar el cierre mensual')
    expect(html()).not.toContain('<button')
    estado.roles = ['ADMIN']
    estado.sinFuncion = ['contabilidad.cierreMensual.consultar']
    expect(html()).toContain('No tienes permiso para consultar el cierre mensual')
    expect(html()).not.toContain('<button')
  })

  it('propone el mes anterior al vigente, también al cambiar de año', () => {
    expect(html()).toContain('noviembre de 2026')
    expect(estado.mesPedido).toEqual({ anio: 2026, mes: 11 })
    html('2027-01-04')
    expect(estado.mesPedido).toEqual({ anio: 2026, mes: 12 })
  })

  it('con todo en orden deja pedir el cierre', () => {
    const salida = html()
    expect(salida).toContain('Días contables cerrados')
    expect(salida).toContain('<span data-tono="exito">Correcto</span>')
    expect(boton(salida)).toBeDefined()
    expect(boton(salida)).not.toContain('disabled')
  })

  it('una verificación fallida bloquea el botón', () => {
    estado.consulta = consulta(
      datos({
        puedeSolicitar: false,
        pasos: [{ codigo: 'MESES_ANTERIORES', nombre: 'Meses anteriores', estado: 'FALLIDO', cantidad: 1, detalle: 'Octubre sigue abierto.' }],
      }),
    )
    const salida = html()
    expect(salida).toContain('<span data-tono="peligro">Bloquea</span>')
    expect(salida).toContain('antes de pedir el cierre')
    expect(boton(salida)).toContain('disabled')
  })

  it('con una solicitud en curso muestra cuál es y no deja pedir otra', () => {
    estado.consulta = consulta(datos({ puedeSolicitar: false, solicitud: { idSolicitud: 7, estado: 'Pendiente', fechaSolicitud: '2026-12-01T09:00:00' } }))
    const salida = html()
    expect(salida).toContain('Solicitud #7')
    expect(salida).not.toContain('antes de pedir el cierre')
    expect(boton(salida)).toBeUndefined()
  })

  it('un mes cerrado solo muestra cuándo se cerró, sin correr el día', () => {
    estado.consulta = consulta(datos({ estado: 'CERRADO', fechaCierre: '2026-12-02T22:30:00', puedeSolicitar: false, pasos: [] }))
    const salida = html()
    expect(salida).toContain('<span data-tono="exito">Cerrado</span>')
    expect(salida).toContain('miércoles, 2 de diciembre de 2026')
    expect(boton(salida)).toBeUndefined()
  })

  it('sin la función de solicitar solo se consulta', () => {
    estado.sinFuncion = ['contabilidad.cierreMensual.solicitar']
    const salida = html()
    expect(salida).toContain('Días contables cerrados')
    expect(boton(salida)).toBeUndefined()
  })

  it('explica los errores de la consulta y de la solicitud', () => {
    estado.consulta = falla(new ApiError('x', 404, 'PERIODO_NO_ENCONTRADO'))
    expect(html()).toContain('Ese mes no está registrado')
    expect(html()).not.toContain('Reintentar')
    estado.consulta = falla(new ApiError('x', 403, 'SIN_PERMISO'))
    expect(html()).toContain('Tu rol no tiene acceso al cierre mensual.')
    expect(html()).toContain('Reintentar')
    estado.consulta = consulta(datos())
    estado.solicitud = { isError: true, error: new ApiError('x', 409, 'SOLICITUD_YA_PENDIENTE') }
    expect(html()).toContain('Ya hay una solicitud de cierre en curso')
  })
})
