import { describe, expect, it } from 'vitest'
import { mensajeErrorRiesgo } from '@/features/clientes/components/riesgo-presentacion'
import { ApiError } from '@/shared/api'
import { translate, type Message } from '@/shared/i18n/catalog'

const ingles = (mensaje: Message) => translate('en', mensaje)

describe('mensajeErrorRiesgo', () => {
  it.each([
    new ApiError('Error de red.', null, 'network_error'),
    new ApiError('Respuesta no disponible.', 503, 'http_503'),
    new ApiError('Respuesta inesperada.', 201, 'respuesta_invalida'),
  ])('pide consultar el historial cuando quedó incierto el registro (%s)', (error) => {
    expect(mensajeErrorRiesgo(error, ingles, true)).toBe(
      "We couldn't confirm the result. Check the history before submitting the assessment again.",
    )
  })

  it('mantiene literal un mensaje externo que coincide con el catálogo de traducción', () => {
    const error = new ApiError('Activo', 400, 'EXTERNO')
    expect(mensajeErrorRiesgo(error, ingles, true)).toBe('Activo')
  })
})
