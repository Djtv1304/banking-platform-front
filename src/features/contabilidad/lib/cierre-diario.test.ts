import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { mensajeErrorCierre, tieneRolCierre } from '@/features/contabilidad/lib/cierre-diario'
import { MENSAJE_NO_DISPONIBLE } from '@/features/contabilidad/lib/mensajes'

describe('cierre diario', () => {
  it('solo CONTADOR, ADMIN y SUPERVISOR tienen el rol del cierre', () => {
    expect(tieneRolCierre(['SUPERVISOR'])).toBe(true)
    expect(tieneRolCierre(['AUDITOR', 'CAJERO'])).toBe(false)
    expect(tieneRolCierre(undefined)).toBe(false)
  })

  it('traduce los códigos del cierre y el 403 según la operación', () => {
    const mensaje = (status: number, code: string, operacion: 'consulta' | 'cierre' = 'cierre') =>
      mensajeErrorCierre(new ApiError('del servidor', status, code), operacion)
    expect(mensaje(409, 'DIA_ANTERIOR_ABIERTO')).toMatch(/días contables anteriores/)
    expect(mensaje(409, 'CIERRE_BLOQUEADO')).toMatch(/verificaciones pendientes/)
    expect(mensaje(409, 'DIA_YA_CERRADO')).toBe('Ese día ya está cerrado.')
    expect(mensaje(403, 'ACCESO_EXCLUSIVO_MATRIZ')).toMatch(/agencia Matriz/)
    expect(mensaje(403, 'SIN_PERMISO', 'consulta')).toBe('Tu rol no tiene acceso al cierre diario.')
    expect(mensaje(403, 'SIN_PERMISO')).toBe('Tu rol no puede cerrar el día.')
    expect(mensaje(501, 'HTTP_501', 'consulta')).toBe(MENSAJE_NO_DISPONIBLE)
    expect(mensaje(500, 'ERROR_INTERNO')).toBe('del servidor')
  })
})
