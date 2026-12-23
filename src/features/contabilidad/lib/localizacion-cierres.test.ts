import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api'
import { mensajeErrorCierre } from '@/features/contabilidad/lib/cierre-diario'
import { mensajeErrorCierreMensual } from '@/features/contabilidad/lib/cierre-mensual'

describe('mensajes de cierre según idioma', () => {
  it('localiza por código conocido y conserva mensajes externos aunque coincidan con una clave', () => {
    const conocido = new ApiError('detalle externo', 409, 'CIERRE_BLOQUEADO')
    expect(mensajeErrorCierre(conocido, 'cierre', 'es')).toBe('No se puede cerrar: hay verificaciones pendientes.')
    expect(mensajeErrorCierre(conocido, 'cierre', 'en')).toBe('Closing is blocked by pending checks.')
    const externo = new ApiError('No se puede cerrar: hay verificaciones pendientes.', 409, 'CODIGO_EXTERNO')
    expect(mensajeErrorCierre(externo, 'cierre', 'en')).toBe(externo.message)
    expect(mensajeErrorCierreMensual(externo, 'solicitud', 'en')).toBe(externo.message)
  })
})
