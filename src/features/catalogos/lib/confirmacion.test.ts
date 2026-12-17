import { describe, expect, it } from 'vitest'
import { presentarConfirmacion } from '@/features/catalogos/lib/confirmacion'

describe('confirmación de catálogos', () => {
  it('distingue solicitud pendiente de cambio aplicado en ambos idiomas', () => {
    const solicitud = { tipo: 'solicitud', id: 42 } as const
    const aplicado = { tipo: 'registro', accion: 'edicion', clave: 'canales', nombre: 'Canales' } as const
    expect(presentarConfirmacion(solicitud, 'es')).toContain('solicitud 42 a aprobación')
    expect(presentarConfirmacion(solicitud, 'en')).toContain('Request 42 was submitted for approval')
    expect(presentarConfirmacion(aplicado, 'es')).toContain('Guardamos los cambios')
    expect(presentarConfirmacion(aplicado, 'en')).toContain('Changes saved')
  })
})
