import { describe, expect, it } from 'vitest'
import { presentarEstadoSolicitud } from '@/features/catalogos/lib/estado-solicitud'

describe('estado de solicitud de comisión', () => {
  it('localiza los estados del contrato y conserva valores desconocidos', () => {
    expect(presentarEstadoSolicitud('Pendiente', 'en')).toBe('Pending')
    expect(presentarEstadoSolicitud('Ejecutada', 'en')).toBe('Executed')
    expect(presentarEstadoSolicitud('Rechazada', 'en')).toBe('Rejected')
    expect(presentarEstadoSolicitud('Pendiente', 'es')).toBe('Pendiente')
    expect(presentarEstadoSolicitud('Estado externo ñ', 'en')).toBe('Estado externo ñ')
  })
})
