import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import { movimientoSchema, sincronizarDirectorio, solicitarMovimiento } from '@/features/usuarios/api/directorio'

const cambio = { accion: 'Cambio', usuario: 32, roles: ['CAJERO'], soporte: false }
const desde = '2026-01-10T00:00:00-05:00'
const hasta = '2026-01-11T00:00:00-05:00'
const pendiente = { idSolicitud: 71, estado: 'Pendiente', requiereAprobacion: true }

describe('SEG-I04.4 · directorio', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it.each([
    { ...cambio, roles: [] }, { ...cambio, roles: ['ADMIN', 'ADMIN'] },
    { ...cambio, usuario: 0 }, { ...cambio, idEntidad: 2 },
    { ...cambio, soporte: true, desde }, { ...cambio, desde, hasta: desde },
    { ...cambio, desde: hasta, hasta: desde }, { ...cambio, desde: '2026-01-10T00:00:00' },
    { accion: 'Baja', usuario: 32, roles: ['ADMIN'] },
  ])('rechaza un movimiento inválido %j', body => {
    expect(movimientoSchema.safeParse(body).success).toBe(false)
  })

  it('acepta soporte acotado y permite un fin transcurrido', () => {
    expect(movimientoSchema.parse({ ...cambio, desde, hasta, soporte: true })).toMatchObject({ desde, hasta })
    expect(movimientoSchema.parse({ ...cambio, hasta })).toEqual({ ...cambio, hasta })
  })

  it('envía el alta anidada y conserva la referencia de aprobación', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 202, data: pendiente })
    const alta = { username: 'qa.1071', nombres: 'Ana', apellidos: 'QA', email: 'qa@example.org',
      cedula: '1724016660', idAgencia: '001', rol: 'CAJERO' as const }
    const result = await solicitarMovimiento({ accion: 'Alta', alta })
    expect(post).toHaveBeenCalledWith('/api/v1/usuarios/directorio/movimientos', { accion: 'Alta', alta })
    expect(result.solicitud).toEqual(pendiente)
  })

  it('exige 202 y aprobación obligatoria para la baja', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ status: 200, data: pendiente })
      .mockResolvedValueOnce({ status: 202, data: { ...pendiente, requiereAprobacion: false } })
    const baja = { accion: 'Baja' as const, usuario: 32 }
    await expect(solicitarMovimiento(baja)).rejects.toThrow()
    await expect(solicitarMovimiento(baja)).rejects.toThrow()
    expect(post).toHaveBeenCalledWith('/api/v1/usuarios/directorio/movimientos', baja)
  })

  it('sincroniza sin cuerpo y conserva errores parciales', async () => {
    const data = { procesados: 3, modificados: 2, errores: 1 }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 200, data, headers: { 'x-request-id': 'trace-sync-1070' } })
    expect(await sincronizarDirectorio()).toMatchObject({ conteo: data, parcial: { traceId: 'trace-sync-1070' } })
    expect(post).toHaveBeenCalledWith('/api/v1/usuarios/directorio/sincronizar')
  })
})
