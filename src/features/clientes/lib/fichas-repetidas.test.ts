import { describe, expect, it } from 'vitest'

import { clasesConDatos, datosParecidos, filtroFicha, textoImpedimento } from '@/features/clientes/lib/fichas-repetidas'
import type { DatosClienteData } from '@/features/clientes/schemas/registro-cliente.schema'
import { translate, type Message } from '@/shared/i18n/catalog'

const persona = {
  tipoCliente: 'NATURAL', nombres: 'Prueba', apellidos: 'Uno', fechaNacimiento: '1990-01-01',
  telefonoCelular: '+593990000000', email: 'prueba@example.com',
} as DatosClienteData
const vacias = { cuentas: 0, tarjetas: 0, creditos: 0, solicitudes: 0, garantias: 0, documentos: 0, relaciones: 0, autorizaciones: 0 }

describe('CLI-I02 · reglas de las fichas repetidas', () => {
  it('compara a las personas por nombre, nacimiento, celular y correo propio', () => {
    expect(datosParecidos(persona)).toEqual({
      nombres: 'Prueba', apellidos: 'Uno', fechaNacimiento: '1990-01-01', telefonoCelular: '+593990000000', email: 'prueba@example.com',
    })
    // Con el correo del tutor, el formulario lo deja en null
    expect(datosParecidos({ ...persona, email: null })).not.toHaveProperty('email')
  })

  it('no compara empresas', () => {
    expect(datosParecidos({ ...persona, tipoCliente: 'JURIDICO', nombres: null, apellidos: null })).toBeNull()
  })

  it.each([
    ['1712345675', { identificacion: '1712345675' }],
    [' AB12345 ', { identificacion: 'AB12345' }],
    ['171', null],
    ['12345678901234', null],
    ['per', { nombre: 'per' }],
    ['Comercial 24 de Mayo', { nombre: 'Comercial 24 de Mayo' }],
    ['pe', null],
  ])('busca «%s» como %o', (texto, filtro) => {
    expect(filtroFicha(texto)).toEqual(filtro)
  })

  it('muestra solo lo que tiene alguna de las dos', () => {
    expect(clasesConDatos([{ cantidades: { ...vacias, cuentas: 2 } }, { cantidades: { ...vacias, documentos: 1 } }])).toEqual(['cuentas', 'documentos'])
  })

  it('traduce los impedimentos y deja el texto del servidor en los que no conoce', () => {
    const en = (mensaje: Message) => translate('en', mensaje)
    expect(textoImpedimento({ codigo: 'TIPOS_DISTINTOS', mensaje: 'x' }, en)).toBe('A person cannot be merged with a company.')
    expect(textoImpedimento({ codigo: 'NUEVO', mensaje: 'Texto del servidor' }, en)).toBe('Texto del servidor')
  })
})
