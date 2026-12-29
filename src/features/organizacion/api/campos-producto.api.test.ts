import { afterEach, describe, expect, it, vi } from 'vitest'

import { consultarCamposProducto, guardarCamposProducto, valoresEditables, type CampoProducto } from '@/features/organizacion/api/campos-producto.api'
import { apiClient } from '@/shared/api'

const campo = {
  clave: 'referencia', etiqueta: 'Referencia', tipo: 'TEXTO', editable: true, obligatorio: true, valor: null,
} satisfies CampoProducto
const ruta = '/api/v1/productos/15/campos-adicionales'

afterEach(() => vi.restoreAllMocks())

describe('campos adicionales de producto', () => {
  it('conserva el identificador y usa la operación de campos del backend', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [campo], status: 200 })
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ status: 204 })
    await expect(consultarCamposProducto(15)).resolves.toEqual([campo])
    await guardarCamposProducto(15, { referencia: 'A-062' })
    expect(get).toHaveBeenCalledWith(ruta, { signal: undefined })
    expect(put).toHaveBeenCalledWith(ruta, { valores: { referencia: 'A-062' } })
  })

  it('excluye valores desconocidos y de lectura, conserva el decimal y representa un opcional vacío', () => {
    const form = new FormData()
    form.set('referencia', '2.3125')
    form.set('visible', 'NO EDITAR')
    form.set('desconocido', 'SIN DEFINICIÓN')
    form.set('notifica', 'false')
    form.set('fecha', '')
    expect(valoresEditables([
      { ...campo, tipo: 'DECIMAL' },
      { ...campo, clave: 'visible', editable: false },
      { ...campo, clave: 'notifica', tipo: 'BOOLEANO' },
      { ...campo, clave: 'fecha', tipo: 'FECHA' },
    ], form)).toEqual({ referencia: '2.3125', notifica: false, fecha: null })
  })

  it('rechaza respuestas sin esquema de campos', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [{ ...campo, clave: 'otro campo' }], status: 200 })
    await expect(consultarCamposProducto(15)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
