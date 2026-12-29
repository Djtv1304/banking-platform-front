import { afterEach, describe, expect, it, vi } from 'vitest'

import { publicarGeografia, revisarGeografia } from '@/features/catalogos/api/importacion-geografia.api'
import { apiClient } from '@/shared/api'

afterEach(() => vi.restoreAllMocks())

describe('carga geográfica', () => {
  it('revisa y publica manteniendo el código territorial con sus ceros', async () => {
    const archivo = new File(['Codigo,Nombre,Edicion,Desde,Hasta\n'], 'dpa.csv', { type: 'text/csv' })
    const revision = {
      idImportacion: 5,
      filas: [{ fila: 2, codigo: '010150', nombre: 'Cabecera QA', edicion: '2027', desde: '2027-01-01', hasta: '', error: null }],
    }
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: revision, status: 201 })
      .mockResolvedValueOnce({ data: { filasAplicadas: 1 }, status: 200 })
    await expect(revisarGeografia(archivo)).resolves.toEqual(revision)
    await expect(publicarGeografia(5)).resolves.toEqual({ filasAplicadas: 1 })
    expect(post).toHaveBeenNthCalledWith(1, '/api/v1/catalogos/geografia/importaciones', archivo, {
      headers: { 'Content-Type': 'text/csv', 'X-Nombre-Archivo': 'dpa.csv' },
    })
    expect(post).toHaveBeenNthCalledWith(2, '/api/v1/catalogos/geografia/importaciones/5/aplicar')
  })
})
