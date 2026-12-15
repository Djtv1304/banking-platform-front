import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { mensajeErrorCatalogo } from '@/features/catalogos/lib/mensajes'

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
