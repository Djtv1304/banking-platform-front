import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { mensajeErrorApertura, tipoDeBorrador, tipoDeConsulta } from '@/features/contabilidad/lib/apertura'

const tipos = [
  { idTipoAsiento: 3, codigo: 'ASIENTO_MANUAL' },
  { idTipoAsiento: 9, codigo: 'MANUAL_APERTURA' },
]

describe('tipo del asiento manual (E4-08)', () => {
  it('«nuevo» sólo abre como apertura con ?tipo=APERTURA', () => {
    expect(tipoDeConsulta('APERTURA')).toBe('APERTURA')
    expect(tipoDeConsulta(null)).toBe('MANUAL')
    expect(tipoDeConsulta('apertura')).toBe('MANUAL')
  })

  it('el borrador guardado conserva su tipo por el código del catálogo', () => {
    expect(tipoDeBorrador(9, tipos)).toBe('APERTURA')
    expect(tipoDeBorrador(3, tipos)).toBe('MANUAL')
    expect(tipoDeBorrador(99, tipos)).toBe('MANUAL')
  })
})

describe('mensajes de la confirmación', () => {
  it('traduce los conflictos y el permiso', () => {
    expect(mensajeErrorApertura(new ApiError('x', 409, 'APERTURA_YA_CONFIRMADA'))).toBe('El inicio desde cero ya estaba confirmado.')
    expect(mensajeErrorApertura(new ApiError('x', 409, 'APERTURA_YA_REGISTRADA'))).toMatch(/asiento de apertura contabilizado/)
    expect(mensajeErrorApertura(new ApiError('x', 403, 'SIN_PERMISO'))).toBe('Tu rol no puede confirmar el inicio de la contabilidad.')
    expect(mensajeErrorApertura(new ApiError('Servidor caído', 503, 'http_503'))).toBe('Servidor caído')
  })
})
