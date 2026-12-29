import { AxiosHeaders } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import { intervaloAccesos } from '@/features/aprobaciones/hooks/useAprobaciones'
import { crearUnidad, solicitarEncargo } from '@/features/organizacion/api/organigrama.api'
import type { Cargo, Unidad } from '@/features/organizacion/api/organigrama.contract'
import { armarArbol, esquemaCargo, esquemaCierre, esquemaEncargo, superioresPosibles, textoFecha } from '@/features/organizacion/lib/organigrama'

const unidad = (idUnidad: number, idUnidadSuperior: number | null = null): Unidad =>
  ({ idUnidad, codigo: `U${idUnidad}`, nombre: `Unidad ${idUnidad}`, idUnidadSuperior, estado: 'A' })

const respuesta = (data: unknown, status: number) => ({ data, status, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } })

// El hook de accesos arrastra la sesión, que arranca el tema y necesita navegador
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

afterEach(() => vi.restoreAllMocks())

describe('jerarquía de unidades', () => {
  const unidades = [unidad(1), unidad(2, 1), unidad(3, 2), unidad(4)]

  it('impide ciclos: ni la propia unidad ni sus descendientes pueden ser su superior', () => {
    expect(superioresPosibles(unidades, 1).map((u) => u.idUnidad)).toEqual([4])
    expect(superioresPosibles(unidades, 3).map((u) => u.idUnidad)).toEqual([1, 2, 4])
    expect(superioresPosibles(unidades, null)).toHaveLength(4)
  })

  it('no pierde unidades ni cargos cuya superior está inactiva', () => {
    const { raices, sinUnidad } = armarArbol([unidad(2, 9), unidad(3, 2)], [{ idCargo: 1, idUnidad: 9 } as Cargo])
    expect(raices.map((n) => n.unidad.idUnidad)).toEqual([2])
    expect(raices[0].hijas.map((n) => n.unidad.idUnidad)).toEqual([3])
    expect(sinUnidad).toHaveLength(1)
  })
})

describe('encargos', () => {
  const base = { idDelegante: '1', idSustituto: '2', desde: '2027-01-01', hasta: '2027-01-05', motivo: 'Vacaciones' }
  const errores = (cambio: Partial<typeof base>) =>
    esquemaEncargo('2026-12-28').safeParse({ ...base, ...cambio }).error?.issues.map((i) => i.path[0]) ?? []

  it('rechaza la fecha final anterior a la inicial, el pasado, la misma persona y más de 90 días', () => {
    expect(errores({})).toEqual([])
    expect(errores({ hasta: '2026-12-31' })).toEqual(['hasta'])
    expect(errores({ desde: '2026-12-27' })).toEqual(['desde'])
    expect(errores({ idSustituto: '1' })).toEqual(['idSustituto'])
    // 90 días contando ambos extremos
    expect(errores({ hasta: '2027-03-31' })).toEqual([])
    expect(errores({ hasta: '2027-04-01' })).toEqual(['hasta'])
  })

  it('el alta queda como solicitud pendiente: solo vale un 202', async () => {
    const aceptada = { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta(aceptada, 202))
    const cuerpo = { idDelegante: 1, idSustituto: 2, desde: '2027-01-01', hasta: '2027-01-05', motivo: 'Vacaciones' }
    await expect(solicitarEncargo(cuerpo)).resolves.toEqual(aceptada)
    expect(post).toHaveBeenCalledWith('/api/v1/organizacion/encargos', cuerpo)
    post.mockResolvedValue(respuesta(aceptada, 200))
    await expect(solicitarEncargo(cuerpo)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})

describe('cargos y ocupaciones', () => {
  const cargo = {
    codigo: 'jefe', nombre: 'Jefatura', idUnidad: '1', funciones: 'f', responsabilidades: 'r', perfilRequerido: 'p',
    esCritico: false, idCargoSubrogante: '', vigenciaDesde: '2027-01-01', vigenciaHasta: '',
  }

  it('exige subrogante en puestos críticos y vigencia coherente', () => {
    expect(esquemaCargo(true).parse(cargo).codigo).toBe('JEFE')
    expect(esquemaCargo(true).safeParse({ ...cargo, esCritico: true }).success).toBe(false)
    expect(esquemaCargo(true).safeParse({ ...cargo, vigenciaHasta: '2026-12-31' }).success).toBe(false)
  })

  it('una ocupación cerrada se acorta pero no se reabre', () => {
    expect(esquemaCierre('2027-01-01', '2027-01-31').safeParse({ hasta: '2027-01-15' }).success).toBe(true)
    expect(esquemaCierre('2027-01-01', '2027-01-31').safeParse({ hasta: '2027-02-01' }).success).toBe(false)
    expect(esquemaCierre('2027-01-01').safeParse({ hasta: '2026-12-31' }).success).toBe(false)
  })
})

describe('respuestas y accesos', () => {
  it('no acepta como unidad una respuesta que no lo es', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta('<html>', 200))
    await expect(crearUnidad({ codigo: 'CRE', nombre: 'Crédito', idUnidadSuperior: null, estado: 'A' })).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('las fechas de calendario no cambian de día por la zona horaria', () => {
    expect(textoFecha('2027-01-01', 'es')).toContain('2027')
  })

  it('sigue consultando los accesos de quien aún no los tiene: un encargo puede empezar con la sesión abierta', () => {
    expect(intervaloAccesos(true, false)).toBe(30_000)
    expect(intervaloAccesos(false, true)).toBe(60_000)
    expect(intervaloAccesos(false, false)).toBe(false)
    expect(intervaloAccesos(undefined, true, new ApiError('Sin permiso', 403, 'SIN_PERMISO'))).toBe(false)
  })
})
