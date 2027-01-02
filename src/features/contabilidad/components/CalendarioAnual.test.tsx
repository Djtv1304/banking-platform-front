import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import type { CalendarioAnual as Datos } from '@/features/contabilidad/api/calendario-anual.contract'
import { CalendarioAnual } from '@/features/contabilidad/components/CalendarioAnual'

const estado = vi.hoisted(() => ({
  roles: ['CONTADOR'] as string[] | undefined,
  administradorPlataforma: false,
  sinFuncion: false,
  consulta: {} as Record<string, unknown>,
  generar: {} as Record<string, unknown>,
  dialogo: null as null | { titulo: string; descripcion: string; onConfirmar: () => void },
}))
const mutate = vi.fn()

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (s: { user: Pick<typeof estado, 'roles' | 'administradorPlataforma'> }) => unknown) => selector({ user: estado }),
  usePuedeFuncion: (_: string, anterior: boolean) => anterior && !estado.sinFuncion,
}))
vi.mock('@/features/contabilidad/hooks/useCalendarioAnual', () => ({
  useCalendarioAnual: () => estado.consulta,
  useGenerarCalendario: () => ({ mutate, isPending: false, isError: false, isSuccess: false, ...estado.generar }),
}))
vi.mock('@/shared/ui', async () => ({
  Aviso: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Cargando: ({ texto }: { texto: string }) => <p>{texto}</p>,
  DialogoConfirmacion: (props: NonNullable<typeof estado.dialogo>) => {
    estado.dialogo = props
    return null
  },
  ErrorApi: (await import('@/shared/ui/error-api')).ErrorApi,
}))

const con = (cambios: Partial<Datos> = {}) => ({
  isPending: false,
  isError: false,
  data: { ultimaFecha: '2027-12-31', siguienteAnio: 2028, feriadosNacionales: 11, impedimento: null, ...cambios },
  refetch: () => undefined,
})
const falla = (error: ApiError) => ({ isPending: false, isError: true, error, refetch: () => undefined })
const html = () => renderToStaticMarkup(<CalendarioAnual />)
const deshabilitado = (salida: string) => /<button[^>]* disabled=""/.test(salida)

describe('CalendarioAnual', () => {
  beforeEach(() => {
    Object.assign(estado, { roles: ['CONTADOR'], administradorPlataforma: false, sinFuncion: false, consulta: con(), generar: {}, dialogo: null })
    mutate.mockClear()
  })

  it('no aparece sin el rol o sin la función', () => {
    estado.roles = ['AUDITOR']
    expect(html()).toBe('')
    estado.roles = ['ADMIN']
    estado.sinFuncion = true
    expect(html()).toBe('')
  })

  it('propone el año que sigue y pide confirmar con los feriados que usará', () => {
    const salida = html()
    expect(salida).toContain('31 de diciembre de 2027')
    expect(salida).toContain('Generar año 2028')
    expect(deshabilitado(salida)).toBe(false)
    expect(estado.dialogo?.titulo).toBe('Generar el calendario de 2028')
    expect(estado.dialogo?.descripcion).toContain('Feriados nacionales registrados: 11.')
    expect(mutate).not.toHaveBeenCalled()
    estado.dialogo?.onConfirmar()
    expect(mutate).toHaveBeenCalledWith(2028, expect.anything())
  })

  it('sin feriados no deja generar y dice quién los registra', () => {
    estado.consulta = con({ feriadosNacionales: 0, impedimento: 'FERIADOS_SIN_REGISTRAR' })
    expect(deshabilitado(html())).toBe(true)
    expect(html()).toContain('Los registra el administrador de plataforma.')
    estado.administradorPlataforma = true
    expect(html()).toContain('Registra primero los feriados nacionales de 2028.')
  })

  it('un impedimento que no conoce también bloquea', () => {
    estado.consulta = con({ impedimento: 'OTRO' })
    expect(deshabilitado(html())).toBe(true)
  })

  it('sin calendario no ofrece generar', () => {
    estado.consulta = con({ ultimaFecha: null, siguienteAnio: null, impedimento: 'CALENDARIO_SIN_BASE' })
    expect(html()).toContain('todavía no tiene calendario contable')
    expect(html()).not.toContain('<button')
  })

  it('muestra el resultado y el rechazo', () => {
    estado.generar = { isSuccess: true, data: { anio: 2028, dias: 366, diasContables: 250, diasFeriados: 11, periodos: 12 } }
    expect(html()).toContain('Generamos el calendario de 2028: 366 días, 250 de ellos contables.')
    estado.generar = { isError: true, variables: 2028, error: new ApiError('x', 409, 'CALENDARIO_EXISTENTE') }
    expect(html()).toContain('El calendario de 2028 ya existe.')
  })

  it('se oculta si el servidor aún no tiene la función y avisa de otros errores', () => {
    estado.consulta = falla(new ApiError('x', 404, 'HTTP_404'))
    expect(html()).toBe('')
    estado.consulta = falla(new ApiError('x', 403, 'SIN_PERMISO'))
    expect(html()).toContain('Tu rol no puede generar el calendario.')
    estado.consulta = { isPending: true, isError: false }
    expect(html()).toContain('Consultando el calendario…')
  })
})
