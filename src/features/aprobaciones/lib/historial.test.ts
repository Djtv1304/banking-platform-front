import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { buscarHistorialAprobaciones } from '@/features/aprobaciones/api/aprobaciones.api'
import { aFiltrosHistorial, esquemaFiltrosHistorial, puedeVerHistorialAprobaciones, resumenAntiguedad } from '@/features/aprobaciones/lib/historial'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const vacio = { estado: '' as const, operacion: '', agencia: '', solicitante: '', aprobador: '', desde: '', hasta: '' }
afterEach(() => vi.restoreAllMocks())

describe('E8-07 · historial de aprobaciones', () => {
  it('solo ADMIN, SUPERVISOR y AUDITOR ven el historial', () => {
    for (const rol of ['ADMIN', 'SUPERVISOR', 'AUDITOR']) expect(puedeVerHistorialAprobaciones([rol])).toBe(true)
    expect(puedeVerHistorialAprobaciones(['CAJERO', 'ASESOR'])).toBe(false)
    expect(puedeVerHistorialAprobaciones(null)).toBe(false)
  })
  it('resalta la pendiente vencida con su edad y un texto, no solo color', () => {
    expect(resumenAntiguedad({ antiguedadDias: 5, vencida: true })).toEqual({ resaltada: true, diasTexto: '5 días', etiquetaAlerta: 'Vencida' })
    expect(resumenAntiguedad({ antiguedadDias: 1, vencida: false }).etiquetaAlerta).toBeNull()
  })
  it('exige rango, salvo para ver todas las pendientes', () => {
    expect(esquemaFiltrosHistorial.safeParse(vacio).success).toBe(false)
    expect(esquemaFiltrosHistorial.safeParse({ ...vacio, estado: 'Pendiente' }).success).toBe(true)
    expect(esquemaFiltrosHistorial.safeParse({ ...vacio, desde: '2025-01-01', hasta: '2026-12-01' }).success).toBe(false)
    expect(aFiltrosHistorial({ ...vacio, estado: 'Pendiente', solicitante: '7' })).toEqual({ estado: 'Pendiente', solicitante: 7 })
  })
  it('envía los filtros en el cuerpo, nunca en la URL', async () => {
    const llamada = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { items: [], total: 0, page: 1, pageSize: 20, diasAlerta: 3 } })
    await buscarHistorialAprobaciones({ solicitante: 7, estado: 'Pendiente', page: 1, pageSize: 20 })
    expect(llamada).toHaveBeenCalledWith('/api/v1/aprobaciones/historial/busqueda', { solicitante: 7, estado: 'Pendiente', page: 1, pageSize: 20 })
  })
})
