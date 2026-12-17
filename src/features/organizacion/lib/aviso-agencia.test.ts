import { describe, expect, it } from 'vitest'
import { translate } from '@/shared/i18n/catalog'
import { presentarAvisoAgencia } from '@/features/organizacion/lib/aviso-agencia'
import { mensajeErrorAgenciaLocalizado } from '@/features/organizacion/lib/agencia-form'
import { ApiError } from '@/shared/api'

describe('avisos de agencia', () => {
  it('actualiza el idioma sin modificar el código personalizado', () => {
    const aviso = { tipo: 'creada', codigo: 'Activo ñ', id: '007' } as const
    expect(presentarAvisoAgencia(aviso, (k, v) => translate('es', k, v))).toBe('Creamos la agencia Activo ñ (ID 007).')
    expect(presentarAvisoAgencia(aviso, (k, v) => translate('en', k, v))).toBe('Branch Activo ñ (ID 007) created.')
  })
  it('preserva errores externos aunque coincidan con una clave', () => {
    const error = new ApiError('Activo', 400, 'EXTERNO')
    expect(mensajeErrorAgenciaLocalizado(error, () => 'Active')).toBe('Activo')
  })
})
