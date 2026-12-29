import { beforeEach, describe, expect, it, vi } from 'vitest'

import { aplicarCargaCiiu, prepararCargaCiiu } from '@/features/catalogos/api/importacion-ciiu.api'

const post = vi.hoisted(() => vi.fn())
vi.mock('@/shared/api', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  apiClient: { post },
}))

const fila = {
  fila: 2,
  Codigo: '99',
  Descripcion: 'División de QA',
  Desde: '2026-12-29',
  Hasta: '',
  Seccion: 'U',
  Version: '4.0',
  error: null,
}

describe('importaciones CIIU', () => {
  beforeEach(() => {
    post.mockReset()
  })

  it('envía el CSV sin multipart y conserva los resultados de la revisión', async () => {
    const data = { idImportacion: 17, filas: [fila] }
    post.mockResolvedValue({ data, status: 201 })
    const archivo = new File(['datos'], 'qa.csv', { type: 'text/csv' })
    await expect(prepararCargaCiiu(archivo)).resolves.toEqual(data)
    expect(post).toHaveBeenCalledWith('/api/v1/catalogos/ciiu/importaciones', archivo, {
      headers: { 'Content-Type': 'text/csv', 'X-Nombre-Archivo': 'qa.csv' },
    })
  })

  it('aplica solo el identificador de revisión y rechaza respuestas fuera del contrato', async () => {
    post.mockResolvedValueOnce({ data: { filasAplicadas: 1 }, status: 200 })
    await expect(aplicarCargaCiiu(17)).resolves.toEqual({ filasAplicadas: 1 })
    expect(post).toHaveBeenCalledWith('/api/v1/catalogos/ciiu/importaciones/17/aplicar')
    post.mockResolvedValueOnce({ data: '<html/>', status: 200 })
    await expect(aplicarCargaCiiu(17)).rejects.toThrow('No se pudo leer la respuesta')
  })
})
