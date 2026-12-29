import { describe, expect, it } from 'vitest'

import { ApiError, mensajePropio, mensajeRestriccion } from '@/shared/api'

describe('PAR-I01 · restricciones en el detalle de cualquier solicitud', () => {
  it.each(['OPERACION_SOLO_SOCIOS', 'AUTORIZACION_TERCEROS_REQUERIDA', 'OPERACION_NO_AUTORIZADA'])('%s se explica sin el código ni hablar de socios', (codigo) => {
    const mensaje = mensajeRestriccion(codigo)!
    expect(mensaje).not.toMatch(/socio|_/i)
    expect(mensajePropio(new ApiError(mensaje, 409, codigo))).toBe(mensaje)
  })

  it('otro código no tiene texto propio', () => {
    expect(mensajeRestriccion('SOLICITUD_DESACTUALIZADA')).toBeUndefined()
    expect(mensajeRestriccion(null)).toBeUndefined()
  })
})
