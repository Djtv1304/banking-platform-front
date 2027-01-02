import { beforeEach, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { guardarTipoPropio, listarTiposPropios } from '@/features/catalogos/api/tipos-propios.api'

vi.mock('@/shared/api', async importOriginal => ({
  ...await importOriginal<typeof import('@/shared/api')>(),
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

const BASE = '/api/v1/catalogos/tipos-transaccion-propios'
const reglas = { nombre: 'Ahorro navideño', idCanales: [1], idSubProductos: [] }

beforeEach(() => vi.resetAllMocks())

it('crea sin estado ni versión: un tipo nuevo nace activo', async () => {
  await guardarTipoPropio({ ...reglas, codigo: 'NAVIDAD', tipoBase: 'Deposito', activo: true })
  expect(apiClient.post).toHaveBeenCalledWith(BASE, { ...reglas, codigo: 'NAVIDAD', tipoBase: 'Deposito' })
  expect(apiClient.put).not.toHaveBeenCalled()
})

it('edita con la versión leída y sin enviar el código ni el tipo base', async () => {
  await guardarTipoPropio({ ...reglas, codigo: 'NAVIDAD', tipoBase: 'Deposito', activo: false, version: 3 })
  expect(apiClient.put).toHaveBeenCalledWith(`${BASE}/NAVIDAD`, { ...reglas, activo: false, version: 3 })
  expect(apiClient.post).not.toHaveBeenCalled()
})

it('rechaza una respuesta que no se puede leer', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: { tipos: [{ codigo: 'X' }], canalesDisponibles: [] } })
  await expect(listarTiposPropios()).rejects.toMatchObject({ code: 'respuesta_invalida' })
})
