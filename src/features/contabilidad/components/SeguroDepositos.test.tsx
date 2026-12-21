import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import { SeguroDepositos } from '@/features/contabilidad/components/SeguroDepositos'
import { seguroDePrueba } from '@/features/contabilidad/lib/seguro-depositos.fixture'

const estado = vi.hoisted(() => ({ conFuncion: true, consulta: {} as Record<string, unknown>, plan: [] as unknown[] }))

vi.mock('@/features/auth', () => ({
  useAuthStore: () => ['CONTADOR'],
  usePuedeFuncion: () => estado.conFuncion,
}))
vi.mock('@/features/contabilidad/hooks/useSeguroDepositos', () => ({ useSeguroDepositos: () => estado.consulta }))
vi.mock('@/features/contabilidad/hooks/usePlanCuentas', () => ({ usePlanCuentas: () => ({ data: estado.plan }) }))
vi.mock('@/features/contabilidad/components/CamposLibros', () => ({
  CifraLibro: ({ titulo, valor }: { titulo: string; valor: number }) => <p>{`${titulo}: ${valor}`}</p>,
}))
vi.mock('@/shared/ui', () => ({
  Aviso: ({ tono = 'info', children }: { tono?: string; children: ReactNode }) => <div data-tono={tono}>{children}</div>,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Cargando: ({ texto }: { texto: string }) => <p>{texto}</p>,
}))

const ok = (data: unknown) => ({ isError: false, data, error: null, refetch: () => undefined })
const falla = (error: ApiError) => ({ isError: true, data: undefined, error, refetch: () => undefined })
const html = () => renderToStaticMarkup(<MemoryRouter><SeguroDepositos mes={{ anio: 2026, mes: 11 }} /></MemoryRouter>)

describe('SeguroDepositos', () => {
  beforeEach(() => {
    estado.conFuncion = true
    estado.consulta = ok(seguroDePrueba())
    estado.plan = [{ idCuentaContable: 11, codigoCuenta: '740405', nombreCuenta: 'Depósitos no cubiertos' }]
  })

  it('oculta datos sin permiso y avisa cuando falta el período', () => {
    estado.conFuncion = false
    expect(html()).toBe('')
    estado.conFuncion = true
    estado.consulta = falla(new ApiError('x', 404, 'PERIODO_NO_ENCONTRADO'))
    expect(html()).toContain('El período seleccionado aún no está registrado')
  })

  it('muestra las primas, los no cubiertos y sus asientos', () => {
    const salida = html()
    expect(salida).toContain('Fecha de corte: lunes, 30 de noviembre de 2026')
    expect(salida).toContain('Prima del mes: 65')
    expect(salida).toContain('Depósitos de 40 clientes: 120000')
    expect(salida).toContain('No cubierto de 1 cliente: 8000')
    expect(salida).toContain('0,6 %')
    expect(salida).toContain('740405 · Depósitos no cubiertos')
    expect(salida).toContain('href="/contabilidad/asientos?asiento=91"')
    expect(salida).toContain('href="/contabilidad/asientos?asiento=92"')
    expect(salida).not.toContain('Los asientos se registran')
  })

  it('antes del último cierre del mes avisa que faltan los asientos', () => {
    estado.plan = []
    const [grupo] = seguroDePrueba().noCubiertosPorCuenta
    estado.consulta = ok(seguroDePrueba({ asientoPrima: null, noCubiertosPorCuenta: [{ ...grupo, asiento: null }] }))
    const salida = html()
    expect(salida).toContain('Los asientos se registran al cerrar el último día contable del mes.')
    expect(salida).toContain('Cuenta 11')
    expect(salida).not.toContain('href=')
  })

  it('dice qué parámetros faltan para calcular', () => {
    estado.consulta = falla(new ApiError('x', 409, 'PARAMETRO_SIN_VALOR', [], undefined, ['SEGURO_DEPOSITOS_PRIMA_VARIABLE']))
    const salida = html()
    expect(salida).toContain('faltan parámetros')
    expect(salida).toContain('Tasa de la prima variable')
    expect(salida).toContain('Reintentar')
  })

  it('mientras carga lo dice', () => {
    estado.consulta = { isError: false, data: undefined, error: null }
    expect(html()).toContain('Calculando el seguro de depósitos…')
  })
})
