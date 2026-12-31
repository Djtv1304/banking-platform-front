import { expect, it, vi } from 'vitest'

import { listarArchivos } from '@/features/clientes/api/archivos'
import { apiClient } from '@/shared/api'

it('conserva el nombre de un documento histórico fuera de las opciones de carga', async () => {
  const respuesta = {
    clases: [{ codigo: 'OTRO', nombre: 'Otro', obligatorioNatural: false, obligatorioJuridico: false }],
    maxBytes: 1024,
    archivos: [{
      idArchivo: 1, claseDocumento: 'VENCIDO', nombreClaseDocumento: 'Respaldo vencido',
      nombreOriginal: 'respaldo.pdf', tipoContenido: 'application/pdf', tamanoBytes: 30,
      estadoAnalisis: 'Limpio', version: 1, reemplazado: false, idArchivoAnterior: null,
      fechaSubida: '2026-12-28T00:00:00Z',
    }],
  }
  const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: respuesta })
  try {
    const listado = await listarArchivos(1)
    expect(listado.clases.map(({ codigo }) => codigo)).toEqual(['OTRO'])
    expect(listado.archivos[0]?.nombreClaseDocumento).toBe('Respaldo vencido')
  } finally {
    get.mockRestore()
  }
})
