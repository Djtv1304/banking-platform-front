import { beforeEach, describe, expect, it, vi } from 'vitest'

import { cargarValores, consultarValores, crearSerie, listarSeries, SIN_CONFIRMAR_SERIE } from '@/features/parametros/api/series.api'
import { serieNuevaSchema } from '@/features/parametros/api/series.contract'
import { apiClient } from '@/shared/api'

vi.mock('@/shared/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/shared/api')>()
  return { ...original, apiClient: { get: vi.fn(), post: vi.fn() } }
})

const RUTA = '/api/v1/parametros/series-indices'
const SERIE = { codigo: 'TASA_ACTIVA', nombre: 'Tasa activa', unidad: 'PORCENTAJE', periodicidad: 'MENSUAL', fuente: 'BCE' }

describe('series de tasas e índices (#869)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lee la lista con o sin último valor y rechaza una unidad desconocida', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: [SERIE, { ...SERIE, codigo: 'IPC', ultimaFecha: '2026-11-30', ultimoValor: '10.25000000' }] })
    const series = await listarSeries()
    expect(series[0].ultimoValor).toBeUndefined()
    // Un servidor sin series oficiales no manda el campo
    expect(series[0].oficial).toBe(false)
    expect(series[1]).toMatchObject({ ultimaFecha: '2026-11-30', ultimoValor: 10.25 })
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: [{ ...SERIE, unidad: 'EUROS' }] })
    await expect(listarSeries()).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('consulta sólo con los filtros usados', async () => {
    const pagina = { items: [{ fecha: '2026-11-30', valor: 10.25, revision: 2, vigente: true, responsable: 'Ana QA(7)', fechaCreacion: '2026-12-01T15:00:00Z' }], total: 1, page: 1, pageSize: 25 }
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: pagina })
    await expect(consultarValores('TASA_ACTIVA', { desde: '', historial: false })).resolves.toEqual(pagina)
    expect(apiClient.get).toHaveBeenLastCalledWith(`${RUTA}/TASA_ACTIVA/valores`, { params: { page: 1, pageSize: 25 }, signal: undefined })
    await consultarValores('A/B', { desde: '2026-01-01', hasta: '2026-12-01', historial: true, page: 3 })
    expect(apiClient.get).toHaveBeenLastCalledWith(`${RUTA}/A%2FB/valores`, { params: { desde: '2026-01-01', hasta: '2026-12-01', historial: true, page: 3, pageSize: 25 }, signal: undefined })
  })

  it('envía los valores como texto y no da por hecha una respuesta que no confirma', async () => {
    const carga = { valores: [{ fecha: '2026-11-30', valor: '0.12345678' }], corregir: false }
    vi.mocked(apiClient.post).mockResolvedValue({ status: 200, data: { registrados: 1, corregidos: 0, sinCambios: 0 } })
    await expect(cargarValores('IPC', carga)).resolves.toMatchObject({ registrados: 1 })
    expect(apiClient.post).toHaveBeenCalledWith(`${RUTA}/IPC/valores`, carga)
    vi.mocked(apiClient.post).mockResolvedValue({ status: 200, data: '' })
    await expect(cargarValores('IPC', carga)).rejects.toMatchObject({ code: SIN_CONFIRMAR_SERIE })
    await expect(crearSerie(serieNuevaSchema.parse(SERIE))).rejects.toMatchObject({ code: SIN_CONFIRMAR_SERIE })
  })

  it('sólo envía «oficial» cuando se pide', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ status: 201, data: { ...SERIE, oficial: true } })
    await expect(crearSerie(serieNuevaSchema.parse({ ...SERIE, oficial: true }))).resolves.toMatchObject({ oficial: true })
    expect(apiClient.post).toHaveBeenLastCalledWith(RUTA, { ...SERIE, oficial: true })
    await crearSerie(serieNuevaSchema.parse(SERIE))
    expect(apiClient.post).toHaveBeenLastCalledWith(RUTA, SERIE)
  })

  it('normaliza el código y exige los datos de la serie', () => {
    expect(serieNuevaSchema.parse({ ...SERIE, codigo: ' ipc_quito ' }).codigo).toBe('IPC_QUITO')
    const malo = serieNuevaSchema.safeParse({ codigo: 'ÍNDICE 1', nombre: ' ', unidad: '', periodicidad: '', fuente: '' })
    expect(malo.error?.issues.map((i) => i.path[0])).toEqual(['codigo', 'nombre', 'unidad', 'periodicidad', 'fuente'])
  })
})
