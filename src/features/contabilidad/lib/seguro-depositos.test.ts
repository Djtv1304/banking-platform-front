import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { faltantesSeguro, formatearTasaSeguro, mensajeErrorSeguro } from '@/features/contabilidad/lib/seguro-depositos'
import { MENSAJE_NO_DISPONIBLE } from '@/features/contabilidad/lib/mensajes'

describe('seguro de depósitos', () => {
  it('las tasas ya vienen en porcentaje', () => {
    expect(formatearTasaSeguro(0.6)).toBe('0,6 %')
    expect(formatearTasaSeguro(0.0525)).toBe('0,0525 %')
  })

  it('nombra los parámetros que faltan y deja lo demás como llega', () => {
    const error = new ApiError('x', 409, 'PARAMETRO_SIN_VALOR', [], undefined, ['SEGURO_DEPOSITOS_PRIMA_FIJA', 'SEGURO_DEPOSITOS_COBERTURA', 'cuenta 8'])
    expect(faltantesSeguro(error)).toEqual(['Tasa de la prima fija', 'Cobertura por cliente', 'cuenta 8'])
  })

  it('traduce los errores de la consulta', () => {
    const mensaje = (status: number, code: string) => mensajeErrorSeguro(new ApiError('del servidor', status, code))
    expect(mensaje(409, 'PARAMETRO_SIN_VALOR')).toMatch(/faltan parámetros/)
    expect(mensaje(409, 'MES_SIN_DIAS_CONTABLES')).toMatch(/días contables/)
    expect(mensaje(409, 'NO_CUBIERTOS_SIN_CUENTA')).toBe('del servidor')
    expect(mensaje(403, 'ACCESO_EXCLUSIVO_MATRIZ')).toMatch(/Matriz/)
    expect(mensaje(403, 'SIN_PERMISO')).toMatch(/Tu rol/)
    expect(mensaje(404, 'HTTP_404')).toBe(MENSAJE_NO_DISPONIBLE)
  })
})
