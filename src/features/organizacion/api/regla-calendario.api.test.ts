import { beforeEach, describe, expect, it, vi } from 'vitest'

import { obtenerReglaCalendario, solicitarReglaCalendario } from '@/features/organizacion/api/regla-calendario.api'
import { apiClient } from '@/shared/api'

vi.mock('@/shared/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/shared/api')>()
  return { ...original, apiClient: { get: vi.fn(), put: vi.fn() } }
})

const RUTA = '/api/v1/productos/subproductos/41/regla-calendario'
const VISTA = {
  fechaConsulta: '2026-12-29',
  vigente: { desplazamiento: 'NINGUNO', baseDias: 360, conteoMeses: 'COMPLETOS' },
  opciones: null,
  historial: [],
  solicitudPendiente: null,
}
const NUEVA = { vigenciaDesde: '2027-01-01', desplazamiento: 'SIGUIENTE', baseDias: 360, conteoMeses: 'COMPLETOS' } as const

describe('regla de calendario del subproducto (#869)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lee la regla y rechaza una respuesta con otra forma', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: VISTA })
    await expect(obtenerReglaCalendario(41)).resolves.toEqual(VISTA)
    expect(apiClient.get).toHaveBeenCalledWith(RUTA, { signal: undefined })
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: { ...VISTA, vigente: { ...VISTA.vigente, baseDias: 364 } } })
    await expect(obtenerReglaCalendario(41)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('propone el cambio y sólo acepta la confirmación de la cola de aprobaciones', async () => {
    vi.mocked(apiClient.put).mockResolvedValue({ status: 202, data: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true } })
    await expect(solicitarReglaCalendario(41, NUEVA)).resolves.toMatchObject({ idSolicitud: 77 })
    expect(apiClient.put).toHaveBeenCalledWith(RUTA, NUEVA)
    vi.mocked(apiClient.put).mockResolvedValue({ status: 200, data: { idSolicitud: 77 } })
    await expect(solicitarReglaCalendario(41, NUEVA)).rejects.toThrow('No se recibió')
  })
})
