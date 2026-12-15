import { beforeEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { obtenerCierreMensual, solicitarCierreMensual } from '@/features/contabilidad/api/cierre-mensual.api'

const RUTA = '/api/v1/contabilidad/periodos/2026/11/cierre'
const mes = { anio: 2026, mes: 11 }

const respuesta = {
  anio: 2026,
  mes: 11,
  estado: 'ABIERTO',
  fechaCierre: null,
  puedeSolicitar: false,
  pasos: [{ codigo: 'DIAS_SIN_CERRAR', nombre: 'Días cerrados', estado: 'FALLIDO', cantidad: 2, detalle: 'Faltan 2 días.' }],
  solicitud: { idSolicitud: 7, estado: 'Pendiente', fechaSolicitud: '2026-12-01T09:00:00' },
}

describe('API del cierre mensual', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('consulta el mes y acepta la fecha de cierre sin zona', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: respuesta, status: 200 })
    await expect(obtenerCierreMensual(mes)).resolves.toEqual(respuesta)
    expect(get).toHaveBeenCalledWith(RUTA)

    const cerrado = { ...respuesta, estado: 'CERRADO', fechaCierre: '2026-12-02T18:30:00', pasos: [], solicitud: null }
    get.mockResolvedValueOnce({ data: cerrado, status: 200 })
    await expect(obtenerCierreMensual(mes)).resolves.toEqual(cerrado)
  })

  it('solicita el cierre sin cuerpo y devuelve la solicitud', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true }, status: 202 })
    await expect(solicitarCierreMensual(mes)).resolves.toEqual({ idSolicitud: 7 })
    expect(post).toHaveBeenCalledWith(RUTA)
  })

  it('rechaza una respuesta que no cumple el contrato', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { ...respuesta, estado: 'OTRO' }, status: 200 })
    await expect(obtenerCierreMensual(mes)).rejects.toMatchObject({ code: 'respuesta_invalida' })
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: {}, status: 202 })
    await expect(solicitarCierreMensual(mes)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
