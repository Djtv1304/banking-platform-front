import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import {
  altaHomologacionSchema,
  consultarHomologacionesCiiu,
  registrarHomologacionCiiu,
  type AltaHomologacionCiiu,
} from '@/features/catalogos/api/homologaciones-ciiu.api'

const ruta = '/api/v1/catalogos/ciiu/homologaciones/42'
const alta = {
  sistema: 'SEPS', codigoExterno: 'PRUEBA-42', vigenciaDesde: '2026-12-28', vigenciaHasta: null,
} satisfies AltaHomologacionCiiu

afterEach(() => vi.restoreAllMocks())

describe('homologaciones CIIU', () => {
  it('consulta por identificador y entrega vigencias abiertas y cerradas', async () => {
    const filas = [
      { idHomologacion: 1, ...alta },
      { idHomologacion: 2, ...alta, sistema: 'BURO', vigenciaHasta: '2027-01-01' },
    ]
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 200, data: filas })
    const { signal } = new AbortController()
    await expect(consultarHomologacionesCiiu(42, signal)).resolves.toEqual(filas)
    expect(get).toHaveBeenCalledWith(ruta, { signal })
  })

  it('propaga 404 de una actividad no vigente como error', async () => {
    const error = new ApiError('Actividad fuera de vigencia', 404, 'CIIU_ACTIVIDAD_NO_VIGENTE')
    vi.spyOn(apiClient, 'get').mockRejectedValue(error)
    await expect(consultarHomologacionesCiiu(42)).rejects.toBe(error)
  })

  it('permite consultar equivalencias históricas por año con la misma sesión', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 200, data: [] })
    await expect(consultarHomologacionesCiiu(42, undefined, 2025)).resolves.toEqual([])
    expect(get).toHaveBeenCalledWith(ruta, { signal: undefined, params: { anio: 2025 } })
  })

  it('registra una equivalencia sin aceptar identidad de entidad en el cuerpo', async () => {
    const fila = { idHomologacion: 1, ...alta }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 201, data: fila })
    await expect(registrarHomologacionCiiu(42, { ...alta, codigoExterno: ' PRUEBA-42 ' })).resolves.toEqual(fila)
    expect(post).toHaveBeenCalledWith(ruta, alta)
    const entradaAdulterada = { ...alta, idEntidad: 3 }
    await expect(registrarHomologacionCiiu(42, entradaAdulterada)).rejects.toThrow()
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('propaga 409 de solape sin intentar una segunda escritura', async () => {
    const error = new ApiError('Solape', 409, 'CIIU_HOMOLOGACION_SOLAPADA')
    const post = vi.spyOn(apiClient, 'post').mockRejectedValue(error)
    await expect(registrarHomologacionCiiu(42, alta)).rejects.toBe(error)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('rechaza fechas invertidas y fechas no ISO', () => {
    expect(altaHomologacionSchema.safeParse({ ...alta, vigenciaHasta: '2026-12-27' }).success).toBe(false)
    expect(altaHomologacionSchema.safeParse({ ...alta, vigenciaDesde: '28/12/2026' }).success).toBe(false)
  })
})
