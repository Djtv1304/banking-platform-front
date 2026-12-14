import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { mensajeErrorCierreMensual } from '@/features/contabilidad/lib/cierre-mensual'
import { MENSAJE_NO_DISPONIBLE } from '@/features/contabilidad/lib/mensajes'

describe('errores del cierre mensual', () => {
  const mensaje = (status: number, code: string, operacion: 'consulta' | 'solicitud' = 'solicitud') =>
    mensajeErrorCierreMensual(new ApiError('del servidor', status, code), operacion)

  it('traduce los códigos del backend', () => {
    expect(mensaje(404, 'PERIODO_NO_ENCONTRADO', 'consulta')).toBe('Ese mes no está registrado en la contabilidad.')
    expect(mensaje(409, 'PERIODO_YA_CERRADO')).toBe('Ese mes ya está cerrado.')
    expect(mensaje(409, 'PERIODO_ANTERIOR_ABIERTO')).toMatch(/meses anteriores/)
    expect(mensaje(409, 'PERIODO_CON_PENDIENTES')).toMatch(/verificaciones pendientes/)
    expect(mensaje(409, 'SOLICITUD_YA_PENDIENTE')).toMatch(/solicitud de cierre en curso/)
    expect(mensaje(403, 'ACCESO_EXCLUSIVO_MATRIZ')).toMatch(/agencia Matriz/)
  })

  it('distingue el 403 por operación y deja el mensaje del servidor en lo demás', () => {
    expect(mensaje(403, 'SIN_PERMISO', 'consulta')).toBe('Tu rol no tiene acceso al cierre mensual.')
    expect(mensaje(403, 'SIN_PERMISO')).toBe('Tu rol no puede pedir el cierre del mes.')
    expect(mensaje(404, 'HTTP_404', 'consulta')).toBe(MENSAJE_NO_DISPONIBLE)
    expect(mensaje(500, 'ERROR_INTERNO')).toBe('del servidor')
  })
})
