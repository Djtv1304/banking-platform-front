import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn() },
}))

import { ApiError, apiClient } from '@/shared/api'
import { mensajeErrorFinDeDia, obtenerFinDeDia } from '@/features/caja/api/caja.api'

const get = vi.mocked(apiClient.get)

beforeEach(() => get.mockReset())

/** Respuesta como la arma `fin_de_dia.consultar` en develop */
const respuesta = {
  idAgencia: '001',
  fecha: '2026-12-09',
  idFechaContable: 340,
  diaCerrado: false,
  listo: false,
  puntos: [
    { codigo: 'JORNADAS_CERRADAS', nombre: 'Jornadas cerradas', estado: 'FALLIDO', cantidad: 2, detalle: '2 jornada(s) abiertas.', pendientes: [{ tipo: 'JORNADA', id: 11, enlace: '/api/v1/caja/jornadas/11' }, { tipo: 'JORNADA', id: 12, enlace: '/api/v1/caja/jornadas/12' }] },
    { codigo: 'BOVEDA_CUADRADA', nombre: 'Saldo de bóveda igual a sus denominaciones', estado: 'OK', cantidad: 0, detalle: 'El saldo actual de cada bóveda coincide con sus denominaciones.', pendientes: [] },
    { codigo: 'INTERBANCARIAS_ENVIADAS', nombre: 'Órdenes interbancarias procesadas', estado: 'NO_DISPONIBLE', cantidad: null, detalle: 'Disponible cuando existan las transferencias interbancarias (E7-14).', pendientes: [] },
  ],
}

describe('fin de día de la agencia (E7-12)', () => {
  it('sin fecha consulta el día en curso', async () => {
    get.mockResolvedValue({ data: respuesta, status: 200 })
    const finDeDia = await obtenerFinDeDia('001')
    expect(get).toHaveBeenCalledWith('/api/v1/caja/agencias/001/fin-de-dia', { params: undefined, signal: undefined })
    expect(finDeDia.puntos.map((punto) => punto.estado)).toEqual(['FALLIDO', 'OK', 'NO_DISPONIBLE'])
  })

  it('con fecha la manda en la consulta', async () => {
    get.mockResolvedValue({ data: { ...respuesta, fecha: '2026-12-01' }, status: 200 })
    await obtenerFinDeDia('002', '2026-12-01')
    expect(get).toHaveBeenCalledWith('/api/v1/caja/agencias/002/fin-de-dia', { params: { fecha: '2026-12-01' }, signal: undefined })
  })

  it('un estado desconocido no pasa como válido', async () => {
    get.mockResolvedValue({ data: { ...respuesta, puntos: [{ ...respuesta.puntos[0], estado: 'RARO' }] }, status: 200 })
    await expect(obtenerFinDeDia('001')).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('traduce los errores de la consulta', () => {
    expect(mensajeErrorFinDeDia(new ApiError('x', 400, 'FECHA_FUTURA'))).toMatch(/posterior al día contable/)
    expect(mensajeErrorFinDeDia(new ApiError('x', 404, 'FECHA_NO_ENCONTRADA'))).toMatch(/no está en el calendario/)
    expect(mensajeErrorFinDeDia(new ApiError('x', 500, 'CALENDARIO_SIN_FECHA'))).toMatch(/calendario contable/)
    expect(mensajeErrorFinDeDia(new ApiError('x', 403, 'SIN_ACCESO_AGENCIA'))).toBe('No tienes acceso a esa agencia.')
    expect(mensajeErrorFinDeDia(new ApiError('x', 403, 'FORBIDDEN'))).toBe('Tu rol no tiene permiso para consultar el fin de día de la agencia.')
  })
})
