import { beforeEach, describe, expect, it, vi } from 'vitest'

import { exportarDiario, exportarMayor } from '@/features/contabilidad/api/libros.api'
import { apiClient } from '@/shared/api'
import { descargarArchivo } from '@/shared/lib'

vi.mock('@/shared/api', async importOriginal => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn() },
}))
vi.mock('@/shared/lib', async importOriginal => ({
  ...(await importOriginal<typeof import('@/shared/lib')>()),
  descargarArchivo: vi.fn(),
}))

const CONSULTA = { fechaDesde: '2026-12-01', fechaHasta: '2026-12-15', idAgencia: '001', estado: 'CONTABILIZADO', page: '2', pageSize: '20', sort: 'numeroAsiento,asc' }

beforeEach(() => vi.clearAllMocks())

describe('exportación de libros (#455)', () => {
  it('el diario lleva los filtros de la consulta sin paginación ni orden y se guarda con el rango en el nombre', async () => {
    const archivo = new Blob(['a;b'], { type: 'text/csv; charset=utf-8' })
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: archivo, status: 200, headers: {} })
    await exportarDiario(CONSULTA, 'csv')
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/contabilidad/asientos/export', {
      params: { fechaDesde: '2026-12-01', fechaHasta: '2026-12-15', idAgencia: '001', estado: 'CONTABILIZADO', formato: 'csv' },
      responseType: 'blob',
    })
    expect(descargarArchivo).toHaveBeenCalledWith('libro-diario_2026-12-01_2026-12-15.csv', archivo)
  })

  it('el mayor va a la ruta de la cuenta y se nombra con su código', async () => {
    const archivo = new Blob(['%PDF'], { type: 'application/pdf' })
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: archivo, status: 200, headers: {} })
    await exportarMayor({ idCuentaContable: 42, codigoCuenta: '110105' }, { fechaDesde: '2026-12-01', fechaHasta: '2026-12-15', page: '1', pageSize: '50' }, 'pdf')
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/contabilidad/cuentas-contables/42/mayor/export', {
      params: { fechaDesde: '2026-12-01', fechaHasta: '2026-12-15', formato: 'pdf' },
      responseType: 'blob',
    })
    expect(descargarArchivo).toHaveBeenCalledWith('libro-mayor-110105_2026-12-01_2026-12-15.pdf', archivo)
  })

  it('si no llega el tipo de archivo pedido no guarda nada', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: new Blob(['<html>'], { type: 'text/html' }), status: 200, headers: {} })
    await expect(exportarDiario(CONSULTA, 'pdf')).rejects.toMatchObject({ code: 'respuesta_invalida' })
    expect(descargarArchivo).not.toHaveBeenCalled()
  })
})
