import { describe, expect, it } from 'vitest'
import { entidadFormSchema, mensajeValidacionEntidad, valoresEntidadInicial } from '@/features/organizacion/lib/entidad-form'

describe('Borrador de configuración inicial de la cooperativa', () => {
  it('empieza vacío, sin asignar datos institucionales ni identificadores administrados por backend', () => {
    const borrador = valoresEntidadInicial()
    expect(borrador.tipoOrganizacion).toBe('Cooperativa de Ahorro y Credito')
    expect(Object.entries(borrador).filter(([key]) => key !== 'tipoOrganizacion').every(([, valor]) => valor === '' || (Array.isArray(valor) && valor.length === 0))).toBe(true)
    expect(borrador).not.toHaveProperty('idEntidad')
    expect(borrador).not.toHaveProperty('modificadoPor')
    expect(borrador).not.toHaveProperty('estado')
    expect(entidadFormSchema.safeParse(borrador).success).toBe(false)
  })

  it('un borrador nuevo no hereda los valores de otro formulario', () => {
    const anterior = valoresEntidadInicial()
    anterior.razonSocial = 'Borrador anterior'
    expect(valoresEntidadInicial().razonSocial).toBe('')
  })
})

describe('Localización de la validación de la cooperativa', () => {
  it('localiza el límite emitido por Zod con su cantidad exacta', () => {
    const result = entidadFormSchema.safeParse({ ...valoresEntidadInicial(), razonSocial: 'a'.repeat(251) })
    const message = result.error?.issues.find(issue => issue.path[0] === 'razonSocial')?.message
    expect(mensajeValidacionEntidad(message, 'es')).toBe('Usa hasta 250 caracteres.')
    expect(mensajeValidacionEntidad(message, 'en')).toBe('Use up to 250 characters.')
  })

  it('traduce errores fijos de Zod y conserva mensajes desconocidos', () => {
    const result = entidadFormSchema.safeParse(valoresEntidadInicial())
    const message = result.error?.issues.find(issue => issue.path[0] === 'razonSocial')?.message
    expect(mensajeValidacionEntidad(message, 'en')).toBe('Complete this field.')
    expect(mensajeValidacionEntidad('Mensaje desconocido.', 'en')).toBe('Mensaje desconocido.')
  })
})
