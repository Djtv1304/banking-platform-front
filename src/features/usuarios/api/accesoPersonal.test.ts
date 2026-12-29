import { afterEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import { desbloquear, leerAcceso, referenciaSchema } from '@/features/usuarios/api/accesoPersonal'

afterEach(() => { vi.restoreAllMocks() })

it('valida la referencia y envía exclusivamente el identificador del caso', async () => {
  const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 204 })
  for (const v of ['abc', '-ABC', '_ABC', 'A'.repeat(61), 'CAFÉ', 'QA 123', 'a@b.c']) {
    await expect(desbloquear(32, v)).rejects.toThrow()
  }
  expect(post).not.toHaveBeenCalled()
  expect(referenciaSchema.safeParse('A'.repeat(60)).success).toBe(true)
  await desbloquear(32, 'A-_1')
  expect(post).toHaveBeenCalledWith('/api/v1/usuarios/32/acceso/desbloquear', { referencia: 'A-_1' })
  post.mockResolvedValueOnce({ status: 200 })
  await expect(desbloquear(32, 'CASO-1')).rejects.toThrow()
})

it('rechaza otra ficha y conserva la decisión del servidor aunque persista el contador', async () => {
  const data = { idUsuario: 3, estado: 'Activo', vigenteDesde: null, vigenteHasta: '2026-12-01T00:00:00Z',
    baja: null, soporteTemporal: false, intentosFallidos: 5, bloqueoHasta: '2026-11-30T13:00:00Z',
    bloqueoTemporal: false, identidadVerificada: false, fueraDeVigencia: true, inactivoPorDesuso: true,
    politica: { intentos: 3, minutosBloqueo: 30, diasSinUso: 90, minutosInactividad: 15 } }
  vi.spyOn(apiClient, 'get').mockResolvedValue({ data })
  const signal = new AbortController().signal
  await expect(leerAcceso(4, signal)).rejects.toThrow()
  expect(await leerAcceso(3, signal)).toEqual(data)
})
