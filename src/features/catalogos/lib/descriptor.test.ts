import { describe, expect, it } from 'vitest'
import { descriptorCatalogo, valorCatalogo } from '@/features/catalogos/lib/descriptor'
import { presentarErrorRegistro } from '@/features/catalogos/lib/registro-form'

describe('interfaz de Canales', () => {
  it('traduce únicamente descriptores originales y valores de modo del contrato', () => {
    expect(descriptorCatalogo('en', 'canales', 'nombre', 'Canales')).toBe('Channels')
    expect(descriptorCatalogo('en', 'canales', 'nombre', 'Canales personalizados')).toBe('Canales personalizados')
    expect(descriptorCatalogo('en', 'canales', 'campos', 'Nombre', 'nombre')).toBe('Name')
    expect(descriptorCatalogo('en', 'canales', 'campos', 'Nombre propio', 'nombre')).toBe('Nombre propio')
    expect(valorCatalogo('en', 'canales', 'modo', 'Presencial')).toBe('In person')
    expect(valorCatalogo('en', 'canales', 'nombre', 'Presencial')).toBe('Presencial')
    expect(valorCatalogo('en', 'canales', 'modo', 'Personalizado')).toBe('Personalizado')
  })
  it('presenta el mismo error de validación en el idioma elegido', () => {
    expect(presentarErrorRegistro('Es obligatorio.', 'en')).toBe('This field is required.')
    expect(presentarErrorRegistro('Es obligatorio.', 'es')).toBe('Es obligatorio.')
  })
})
