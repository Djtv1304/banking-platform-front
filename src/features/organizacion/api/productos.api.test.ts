import { expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import { listarTiposProducto } from '@/features/organizacion/api/productos.api'

vi.mock('@/shared/api', () => ({ apiClient: { get: vi.fn() } }))

it.each([1, 7])('consulta los tipos del grupo %i', async idGrupoProducto => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: [], status: 200 })
  await listarTiposProducto(idGrupoProducto)
  expect(apiClient.get).toHaveBeenLastCalledWith('/api/v1/productos/tipos', { params: { idGrupoProducto } })
})
