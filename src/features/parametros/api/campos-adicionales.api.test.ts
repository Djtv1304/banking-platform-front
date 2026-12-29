import { afterEach, expect, it, vi } from 'vitest'

import { ambitosCampo, crearDefinicionCampo, leerDefinicionCampo } from '@/features/parametros/api/campos-adicionales.api'
import { apiClient } from '@/shared/api'

function formulario() {
  const datos = new FormData()
  datos.set('ambito', 'PRODUCTO')
  datos.set('clave', 'numero_socio')
  datos.set('etiqueta', 'Número de socio')
  datos.set('tipo', 'TEXTO')
  datos.set('SUPERVISOR', 'leer')
  datos.set('ADMIN', 'editar')
  return datos
}

afterEach(() => vi.restoreAllMocks())

it.each(ambitosCampo)('publica una definición de %s solo con los roles seleccionados', async (ambito) => {
  const datos = formulario()
  datos.set('ambito', ambito)
  const resultado = leerDefinicionCampo(datos)
  if (!resultado.success) throw resultado.error
  const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { idCampo: 12 } })
  await expect(crearDefinicionCampo(resultado.data)).resolves.toEqual({ idCampo: 12 })
  expect(post).toHaveBeenCalledWith(`/api/v1/parametros/campos-adicionales/${ambito}`, {
    clave: 'numero_socio', etiqueta: 'Número de socio', tipo: 'TEXTO',
    obligatorio: false, esPersonal: false, finalidad: null, longitudMaxima: null,
    minimo: null, maximo: null,
    roles: [{ rol: 'ADMIN', puedeEditar: true }, { rol: 'SUPERVISOR', puedeEditar: false }],
  })
})

it('exige finalidad para datos personales y edición para campos obligatorios', () => {
  const datos = formulario()
  datos.set('esPersonal', 'on')
  expect(leerDefinicionCampo(datos).success).toBe(false)
  datos.set('finalidad', 'Validar la afiliación')
  datos.set('obligatorio', 'on')
  datos.delete('ADMIN')
  expect(leerDefinicionCampo(datos).success).toBe(false)
  datos.set('ADMIN', 'editar')
  expect(leerDefinicionCampo(datos).success).toBe(true)
})
