import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
import { getVisibleSections } from '@/app/navigation/navigation'
import { getAccessProfile } from '@/features/auth'
import { apiClient } from '@/shared/api'
import { ApiError } from '@/shared/api'
import { alternarModulo, cambiosEntidadPlataforma, editarEntidadPlataforma, entidadPlataformaFormSchema, registrarEntidad } from '@/features/organizacion/api/plataforma-entidades'
import { EntidadesPlataformaPage } from '@/features/organizacion/pages/EntidadesPlataformaPage'

const consulta = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown, pendiente: false }))
vi.mock('@tanstack/react-query', async (original) => ({
  ...(await original<typeof import('@tanstack/react-query')>()),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: () => ({ data: consulta.data, error: consulta.error, isPending: consulta.pendiente, isSuccess: consulta.data !== undefined, refetch: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
}))

const nueva = { idEntidad: 2, nombre: 'Cooperativa Ficticia', ruc: '1790000000001', estado: 'I', organizacionPendiente: true } as const
const principal = { ...nueva, idEntidad: 1, nombre: null, ruc: null, estado: 'A' } as const
const html = () => renderToStaticMarkup(<MemoryRouter><EntidadesPlataformaPage /></MemoryRouter>)

beforeEach(() => { consulta.data = [principal, nueva]; consulta.error = null; consulta.pendiente = false; vi.restoreAllMocks() })

describe('Entidades de la plataforma', () => {
  it('lista y ofrece crear la organización solo donde falta y no es la principal', () => {
    const salida = html()
    expect(salida).toContain('Cooperativa Ficticia')
    expect(salida).toContain('aria-label="Crear la organización de la entidad 2"')
    expect(salida).not.toContain('aria-label="Crear la organización de la entidad 1"')
    expect(salida).toContain('href="/plataforma/entidades/alta"')
    expect(salida).toContain('href="/plataforma/entidades/alta?entidad=2"')
    expect(salida).not.toContain('alta?entidad=1"')
  })

  it('muestra carga, vacío y error', () => {
    consulta.data = undefined
    consulta.pendiente = true
    expect(html()).toContain('aria-busy="true"')
    consulta.pendiente = false
    consulta.data = []
    expect(html()).toContain('Todavía no hay entidades registradas.')
    consulta.data = undefined
    consulta.error = new ApiError('Sin permiso', 403, 'SIN_PERMISO')
    expect(html()).toContain('Sin permiso')
  })

  it('la consola no está en el menú del core', () => {
    const rutas = getVisibleSections(getAccessProfile(['ADMIN']), ['ADMIN'], []).flatMap((s) => s.items.map((i) => i.to))
    expect(rutas).not.toContain('/plataforma/entidades')
    expect(html()).toContain('aria-label="Módulos de la entidad 2"')
  })

  it('marcar un módulo incluye sus dependencias y quitarlo, a quienes dependen de él', () => {
    const catalogo = [
      { codigo: 'clientes', nombre: 'Clientes', base: false, dependencias: [] },
      { codigo: 'cuentas', nombre: 'Cuentas', base: false, dependencias: ['clientes'] },
      { codigo: 'caja', nombre: 'Caja', base: false, dependencias: ['cuentas'] },
    ]
    const todo = alternarModulo(catalogo, new Set(), 'caja', true)
    expect([...todo].sort()).toEqual(['caja', 'clientes', 'cuentas'])
    expect([...alternarModulo(catalogo, todo, 'clientes', false)]).toEqual([])
  })

  it('valida el RUC y envía solo lo necesario', async () => {
    const valida = (ruc: string, registrado?: string) => entidadPlataformaFormSchema(registrado).safeParse({ nombre: 'Xy', ruc, estado: 'I' }).success
    expect(valida('1790000000002')).toBe(false)
    // Dígito verificador de persona natural incorrecto: se rechaza al registrarlo, no al conservarlo
    expect(valida('1711111111001')).toBe(false)
    expect(valida('1711111111001', '1790000000001')).toBe(false)
    expect(valida('1711111111001', '1711111111001')).toBe(true)
    expect(cambiosEntidadPlataforma(nueva, { nombre: nueva.nombre, ruc: nueva.ruc, estado: 'A' })).toEqual({ estado: 'A' })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: nueva })
    await registrarEntidad({ nombre: 'x', ruc: nueva.ruc, estado: 'I' })
    expect(post).toHaveBeenCalledWith('/api/v1/plataforma/entidades', { nombre: 'x', ruc: nueva.ruc })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: nueva })
    await editarEntidadPlataforma(2, { nombre: 'y' })
    expect(patch).toHaveBeenCalledWith('/api/v1/plataforma/entidades/2', { nombre: 'y' })
  })
})
