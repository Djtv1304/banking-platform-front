import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api'
import { translate, type Message, type MessageValues } from '@/shared/i18n/catalog'
import { dineroCreditoExacto, ErrorInterfazCredito, errorCredito, estadoCredito, relacionLaboralCredito } from '@/features/credito/presentacion'

const es = (key: Message, values?: MessageValues) => translate('es', key, values)
const en = (key: Message, values?: MessageValues) => translate('en', key, values)

describe('presentación de Crédito', () => {
  it('traduce el mismo error que pertenece al frontend al cambiar el idioma', () => {
    const error = new ErrorInterfazCredito('Selecciona un subproducto de crédito.')
    expect(errorCredito(es, error)).toBe('Selecciona un subproducto de crédito.')
    expect(errorCredito(en, error)).toBe('Select a credit subproduct.')
  })

  it('conserva un detalle externo incluso si coincide con una etiqueta del catálogo', () => {
    const error = new ApiError('Selecciona un subproducto de crédito.', 422, 'QA_EXTERNO')
    expect(errorCredito(en, error)).toBe(error.message)
    const invalid = new ApiError('No pudimos leer la situación financiera.', 422, 'respuesta_invalida')
    expect(errorCredito(en, invalid)).toBe(invalid.message)
  })

  it('preserva los dígitos decimales de situación financiera en ambos idiomas', () => {
    const amount = '-1234567890123456.78'
    expect(dineroCreditoExacto('es', amount)).toBe('USD -1234567890123456,78')
    expect(dineroCreditoExacto('en', amount)).toBe('USD -1234567890123456.78')
  })

  it('localiza únicamente relaciones laborales controladas', () => {
    expect(relacionLaboralCredito(es, 'DEPENDIENTE')).toBe('Dependiente')
    expect(relacionLaboralCredito(en, 'DEPENDIENTE')).toBe('Employee')
    expect(relacionLaboralCredito(en, 'RELACION_QA')).toBe('RELACION_QA')
    expect(relacionLaboralCredito(en, null)).toBeNull()
  })

  it('localiza estados cerrados y deja intacto un código desconocido', () => {
    expect(estadoCredito(es, 'APROBADA')).toBe('APROBADA')
    expect(estadoCredito(en, 'APROBADA')).toBe('Approved')
    expect(estadoCredito(en, 'Estado propio ñ')).toBe('Estado propio ñ')
    expect(estadoCredito(en, null)).toBeNull()
  })
})
