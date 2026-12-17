import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { mensajeErrorCatalogo, mensajeErrorCatalogoLocalizado } from '@/features/catalogos/lib/mensajes'

describe('alta de comisiones (#770)', () => {
  it('fuera de norma muestra la regla que explica el backend', () => {
    const error = new ApiError('La comisión está fuera de norma: un servicio básico no se cobra…', 422, 'COMISION_FUERA_DE_NORMA')
    expect(mensajeErrorCatalogo(error)).toBe(error.message)
  })

  it('sin la versión inicial de tarifa dice que no se registró y no pide reintentar', () => {
    const mensaje = mensajeErrorCatalogo(new ApiError('Falta la versión inicial de la tarifa (E1-12).', 503, 'CONFIGURACION_INCOMPLETA'))
    expect(mensaje).toMatch(/^La comisión no se registró/)
    expect(mensaje).toMatch(/no hace falta reintentar/)
  })
})
describe('errores de catálogos localizados', () => {
  const traducir = (s: string) => `translated:${s}`
  it('traduce el mensaje propio de un código conocido', () => {
    expect(mensajeErrorCatalogoLocalizado(new ApiError('externo', 404, 'CATALOGO_NO_EXISTE'), traducir)).toBe('translated:Ese catálogo no existe.')
  })
  it('conserva el texto externo incluso si coincide con una clave', () => {
    const texto = 'Ese catálogo no existe.'
    expect(mensajeErrorCatalogoLocalizado(new ApiError(texto, 400, 'DATOS_INVALIDOS'), traducir)).toBe(texto)
    expect(mensajeErrorCatalogoLocalizado(new ApiError(texto, 400, 'CODIGO_DESCONOCIDO'), traducir)).toBe(texto)
  })
})
