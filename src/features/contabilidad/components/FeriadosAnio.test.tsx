import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import type { Feriado } from '@/features/contabilidad/api/feriados.contract'
import { FeriadosAnio } from '@/features/contabilidad/components/FeriadosAnio'

const estado = vi.hoisted(() => ({
  roles: ['CONTADOR'] as string[] | undefined,
  administradorPlataforma: true,
  consulta: { isPending: false, isError: false, data: [] as Feriado[], error: null, refetch: () => undefined } as Record<string, unknown>,
}))

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (s: { user: Pick<typeof estado, 'roles' | 'administradorPlataforma'> }) => unknown) => selector({ user: estado }),
}))

vi.mock('@/features/catalogos', () => ({
  useCiudades: (pais?: string) => ({ data: pais ? [{ idCiudad: 1, codigoPais: 'ECU', nombre: 'Quito', provincia: 'Pichincha' }] : [] }),
}))

vi.mock('@/features/contabilidad/hooks/useFeriados', () => ({
  useFeriados: () => estado.consulta,
  useEliminarFeriado: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock('@/features/contabilidad/components/FeriadoDialog', () => ({ FeriadoDialog: () => null }))

vi.mock('@/shared/ui', async () => ({
  Aviso: ({ tono = 'info', children }: { tono?: string; children: ReactNode }) => <div data-tono={tono}>{children}</div>,
  Badge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Cargando: ({ texto }: { texto: string }) => <p>{texto}</p>,
  DialogoConfirmacion: () => null,
  ErrorApi: (await import('@/shared/ui/error-api')).ErrorApi,
}))

const feriado = (cambios: Partial<Feriado> = {}): Feriado => ({
  idFeriado: 1,
  nombre: 'Navidad',
  fechaDesde: '2026-12-25',
  fechaHasta: '2026-12-25',
  fechaOriginal: null,
  esTrasladado: false,
  motivoTraslado: null,
  festivaNacional: true,
  idCiudad: null,
  ...cambios,
})

const html = () => renderToStaticMarkup(<FeriadosAnio fechaVigente="2026-12-02" />)

describe('FeriadosAnio', () => {
  beforeEach(() => {
    estado.roles = ['CONTADOR']
    estado.administradorPlataforma = true
    estado.consulta = { isPending: false, isError: false, data: [], error: null, refetch: () => undefined }
  })

  it('no aparece para un rol sin acceso a los feriados', () => {
    estado.roles = ['AUDITOR']
    expect(html()).toBe('')
    estado.roles = undefined
    expect(html()).toBe('')
  })

  it('lista los feriados del año con sus acciones', () => {
    estado.roles = ['SUPERVISOR']
    estado.consulta = {
      ...estado.consulta,
      data: [
        feriado(),
        feriado({ idFeriado: 2, nombre: 'Fundación de Quito', festivaNacional: false, idCiudad: 1, fechaDesde: '2026-12-07', fechaHasta: '2026-12-07' }),
        feriado({ idFeriado: 4, nombre: 'Fiesta sin ciudad', festivaNacional: false, idCiudad: 99, fechaDesde: '2026-12-08', fechaHasta: '2026-12-08' }),
        feriado({ idFeriado: 3, nombre: 'Primer Grito', esTrasladado: true, fechaOriginal: '2026-08-10', motivoTraslado: 'Ley de feriados', fechaDesde: '2026-08-07', fechaHasta: '2026-08-07' }),
      ],
    }
    const salida = html()
    expect(salida).toContain('>Feriados</h2>')
    expect(salida).toContain('2026')
    expect(salida).toContain('aria-label="Editar Navidad"')
    expect(salida).toContain('aria-label="Eliminar Navidad"')
    // Los locales también se cambian, con su ciudad a la vista
    expect(salida).toContain('aria-label="Editar Fundación de Quito"')
    expect(salida).toContain('aria-label="Eliminar Fundación de Quito"')
    expect(salida).toContain('<span>Local: Quito</span>')
    expect(salida).toContain('<span>Local</span>')
    // Ya pasó: no se cambia ni se borra
    expect(salida).not.toContain('aria-label="Editar Primer Grito"')
    expect(salida).not.toContain('aria-label="Eliminar Primer Grito"')
    expect(salida).toContain('trasladado del')
    expect(salida).toContain('(Ley de feriados)')
  })

  it('deja los nacionales al administrador de plataforma', () => {
    estado.administradorPlataforma = false
    estado.consulta = {
      ...estado.consulta,
      data: [feriado(), feriado({ idFeriado: 2, nombre: 'Fundación de Quito', festivaNacional: false, idCiudad: 1, fechaDesde: '2026-12-07', fechaHasta: '2026-12-07' })],
    }
    const salida = html()
    expect(salida).toContain('Navidad')
    expect(salida).not.toMatch(/aria-label="(Editar|Eliminar) Navidad"/)
    expect(salida.match(/aria-label="(Editar|Eliminar) Fundación de Quito"/g)).toHaveLength(2)
    expect(salida).toContain('Los nacionales los registra el administrador de plataforma')
  })

  it('avisa si el año no tiene feriados y si la consulta falla', () => {
    expect(html()).toContain('No hay feriados registrados en 2026.')
    estado.consulta = { ...estado.consulta, isError: true, error: new ApiError('x', 403, 'SIN_PERMISO', [], 'qa-feriados-0001') }
    expect(html()).toContain('Tu rol no tiene acceso a los feriados.')
    expect(html()).toContain('qa-feriados-0001')
    expect(html()).toContain('Reintentar')
  })
})
