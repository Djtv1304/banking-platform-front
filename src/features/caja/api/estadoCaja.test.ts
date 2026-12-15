import { describe, expect, it, vi } from 'vitest'

import { cambiarEstadoCaja } from '@/features/caja/api/caja.api'
import { cambioEstadoCajaSchema } from '@/features/caja/api/caja.contract'
import { apiClient } from '@/shared/api'

describe('estado de la caja física', () => {
  it('exige motivo al desactivar y no al activar', () => {
    expect(cambioEstadoCajaSchema.safeParse({ activa: false }).success).toBe(false)
    expect(cambioEstadoCajaSchema.safeParse({ activa: false, motivo: 'abc' }).success).toBe(false)
    expect(cambioEstadoCajaSchema.safeParse({ activa: false, motivo: 'Mantenimiento' }).success).toBe(true)
    expect(cambioEstadoCajaSchema.safeParse({ activa: true }).success).toBe(true)
  })

  it('envía el PATCH y valida la respuesta', async () => {
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      status: 200,
      data: { idCajaFisica: 4, idAgencia: '001', codigoCaja: 'C04', activa: true, activaAnterior: false },
    })
    const r = await cambiarEstadoCaja(4, { activa: true })
    expect(patch).toHaveBeenCalledWith('/api/v1/caja/cajas-fisicas/4/estado', { activa: true })
    expect(r.activa).toBe(true)
  })

  it('rechaza una respuesta sin el contrato', async () => {
    vi.spyOn(apiClient, 'patch').mockResolvedValue({ status: 200, data: { ok: 1 } })
    await expect(cambiarEstadoCaja(4, { activa: true })).rejects.toThrow()
  })
})
