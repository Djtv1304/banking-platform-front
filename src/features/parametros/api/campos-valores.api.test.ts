import { afterEach, describe, expect, it, vi } from 'vitest'

import { consultarCampos, guardarCampos, valoresEditables, type CampoAdicional } from '@/features/parametros/api/campos-valores.api'
import { apiClient } from '@/shared/api'

const campo = {
  clave: 'referencia', etiqueta: 'Referencia', tipo: 'TEXTO', editable: true, obligatorio: true, valor: null,
} satisfies CampoAdicional

afterEach(() => vi.restoreAllMocks())

describe('valores de campos adicionales', () => {
  it.each([
    ['productos', 15, '/api/v1/productos/15/campos-adicionales'],
    ['canales', 15, '/api/v1/catalogos/canales/15/campos-adicionales'],
    ['oficinas', '001', '/api/v1/organizacion/agencias/001/campos-adicionales'],
    ['clientes', 15, '/api/v1/clientes/15/campos-adicionales'],
    ['garantias', 15, '/api/v1/creditos/bienes-garantia/15/campos-adicionales'],
  ] as const)('usa la operación de %s con el identificador solicitado', async (recurso, id, ruta) => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [campo], status: 200 })
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ status: 204 })
    await expect(consultarCampos(recurso, id)).resolves.toEqual([campo])
    await guardarCampos(recurso, id, { referencia: 'A-062' })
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
    await expect(consultarCampos('productos', 15)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
