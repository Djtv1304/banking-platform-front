import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'

import {
  consultarCampos,
  consultarCamposPersonales,
  desafiarCampoPersonal,
  guardarCampos,
  guardarCamposPersonales,
  prefijoCampos,
  revelarCampoPersonal,
  valoresEditables,
  type CampoAdicional,
} from '@/features/parametros/api/campos-valores.api'
import { apiClient } from '@/shared/api'

const campo = {
  clave: 'referencia', etiqueta: 'Referencia', tipo: 'TEXTO', editable: true, obligatorio: true, valor: null,
} satisfies CampoAdicional

afterEach(() => vi.restoreAllMocks())

it('refresca solo los campos del ámbito y de la sesión que cambió la definición', async () => {
  const cache = new QueryClient()
  const sesion = ['org_a', 'asesor'] as const
  const prefijo = prefijoCampos('clientes', sesion)
  const propias = [[...prefijo, 1], [...prefijo, 2]]
  const aisladas = [
    [...prefijoCampos('clientes', ['org_b', 'asesor']), 1],
    [...prefijoCampos('clientes', ['org_a', 'otro']), 1],
    [...prefijoCampos('oficinas', sesion), 1],
    [...prefijoCampos('clientes', sesion, true), 1],
  ]
  for (const clave of [...propias, ...aisladas]) cache.setQueryData(clave, [campo])
  await cache.invalidateQueries({ queryKey: prefijo })
  expect(propias.every(clave => cache.getQueryState(clave)?.isInvalidated)).toBe(true)
  expect(aisladas.some(clave => cache.getQueryState(clave)?.isInvalidated)).toBe(false)
})

describe('valores de campos adicionales', () => {
  it.each([
    ['productos', 15, '/api/v1/productos/15/campos-adicionales'],
    ['canales', 15, '/api/v1/catalogos/canales/15/campos-adicionales'],
    ['oficinas', '001', '/api/v1/organizacion/agencias/001/campos-adicionales'],
    ['clientes', 15, '/api/v1/clientes/15/campos-adicionales'],
    ['empresas', 15, '/api/v1/clientes/15/campos-adicionales?ambito=EMPRESA'],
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

describe.each([
  ['clientes', 15, '/api/v1/clientes/15/campos-adicionales/personales'],
  ['empresas', 15, '/api/v1/clientes/15/campos-adicionales/personales?ambito=EMPRESA'],
  ['garantias', 15, '/api/v1/creditos/bienes-garantia/15/campos-adicionales/personales'],
  ['productos', 15, '/api/v1/productos/15/campos-adicionales/personales'],
  ['canales', 15, '/api/v1/catalogos/canales/15/campos-adicionales/personales'],
  ['oficinas', '001', '/api/v1/organizacion/agencias/001/campos-adicionales/personales'],
] as const)('campos personales de %s', (recurso, id, ruta) => {
  it('admite metadatos sin valor y rechaza un valor en la consulta de campos', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [campo], status: 200 })
    await expect(consultarCamposPersonales(recurso, id)).resolves.toEqual([campo])
    expect(get).toHaveBeenCalledWith(ruta, { signal: undefined })
    get.mockResolvedValue({ data: [{ ...campo, valor: 'sintético' }], status: 200 })
    await expect(consultarCamposPersonales(recurso, id)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('envía el valor y la prueba MFA en el cuerpo de las operaciones del recurso', async () => {
    const desafio = { idDesafio: 'reto', comprobante: 'firma', expiraEn: '2027-01-01T12:00:00Z', requiereCodigo: true }
    const prueba = { idDesafio: desafio.idDesafio, comprobante: desafio.comprobante, codigo: '123456' }
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: desafio, status: 200 })
      .mockResolvedValueOnce({ data: { valor: 'privado' }, status: 200 })
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ status: 204 })
    await guardarCamposPersonales(recurso, id, { referencia: 'privado' })
    await expect(desafiarCampoPersonal(recurso, id, 'referencia')).resolves.toEqual(desafio)
    await expect(revelarCampoPersonal(recurso, id, 'referencia', prueba)).resolves.toEqual({ valor: 'privado' })
    expect(put).toHaveBeenCalledWith(ruta, { valores: { referencia: 'privado' } })
    const [camino, ambito] = ruta.split('?')
    const consulta = ambito ? `?${ambito}` : ''
    expect(post).toHaveBeenNthCalledWith(1, `${camino}/revelacion/desafio${consulta}`, { clave: 'referencia' })
    expect(post).toHaveBeenNthCalledWith(2, `${camino}/revelacion${consulta}`, { clave: 'referencia', ...prueba })
  })

  it('rechaza desafíos sin MFA obligatorio', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { idDesafio: null, comprobante: null, expiraEn: null, requiereCodigo: false }, status: 200,
    })
    await expect(desafiarCampoPersonal(recurso, id, 'referencia')).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
