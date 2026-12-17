import { describe, expect, it } from 'vitest'

import { mensajeErrorReincorporacion } from '@/features/clientes/lib/estado-presentacion'
import { ApiError } from '@/shared/api'
import { isMessage, translate } from '@/shared/i18n/catalog'

describe('mensajeErrorReincorporacion', () => {
  const ingles = (source: string) => isMessage(source) ? translate('en', source) : source

  it('localiza el código conocido aunque el servidor use el mismo texto', () => {
    const error = new ApiError(
      'Ya existe una solicitud de reincorporación pendiente para este cliente.',
      409,
      'REINCORPORACION_PENDIENTE',
    )
    expect(mensajeErrorReincorporacion(error, ingles)).toBe('A reinstatement request is already pending for this client.')
  })

  it('conserva el texto literal de un código desconocido', () => {
    const error = new ApiError('Activo', 409, 'CODIGO_DESCONOCIDO')
    expect(mensajeErrorReincorporacion(error, ingles)).toBe('Activo')
  })
})
