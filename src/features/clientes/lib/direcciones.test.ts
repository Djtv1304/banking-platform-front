import { describe, expect, it } from 'vitest'
import { direccionCambioSchema, direccionGestionSchema, direccionNuevaSchema } from '@/features/clientes/api/direcciones.contract'
import { accionesDireccion, cambiosDireccion, direccionFormSchema, payloadDireccion, puedeGestionarDirecciones, valoresDireccion, valoresEdicion } from '@/features/clientes/lib/direcciones'

const direccion = {
  idDireccion: 1, tipoDireccion: 'Domicilio' as const, codigoPais: 'ECU', idCiudad: 1,
  sector: null, calleDireccion: 'Calle de prueba 123', referenciaUbicacion: 'Frente al parque',
  codigoPostal: null, esPrincipal: true, estado: 'Activo' as const,
}

describe('C-07 contrato y decisiones de gestión', () => {
  it('gestiona con clientes:editar', () => expect(puedeGestionarDirecciones(['clientesEditar'])).toBe(true))
  it.each([['clientesEstado'], ['ADMIN'], []])('no gestiona con %j', (...permisos) => expect(puedeGestionarDirecciones(permisos)).toBe(false))
  it('conserva país, ciudad y estado necesarios para editar', () => expect(direccionGestionSchema.parse(direccion)).toEqual(direccion))
  it('convierte la ciudad a número y vacíos opcionales a null sin campos UI', () => {
    const form = direccionFormSchema.parse({ ...valoresDireccion(direccion), calleDireccion: '  Nueva calle 9  ' })
    const body = payloadDireccion(form)
    expect(body.calleDireccion).toBe('Nueva calle 9')
    expect(body.idCiudad).toBe(1)
    expect(body.codigoPostal).toBeNull()
    expect(body).not.toHaveProperty('provincia')
    expect(direccionNuevaSchema.parse(body)).toEqual(body)
  })
  it('al editar, lo enmascarado empieza vacío y solo se envía lo que se escribe', () => {
    const form = valoresEdicion({ ...direccion, sector: '***', calleDireccion: 'Cal***', referenciaUbicacion: '***' })
    expect(form).toMatchObject({ sector: '', calleDireccion: '', referenciaUbicacion: '' })
    expect(cambiosDireccion(direccion, payloadDireccion(form))).toEqual({})
    // El código postal no se enmascara: se precarga y se puede vaciar
    const conPostal = { ...direccion, codigoPostal: '170135' }
    expect(valoresEdicion(conPostal).codigoPostal).toBe('170135')
    expect(cambiosDireccion(conPostal, payloadDireccion({ ...valoresEdicion(conPostal), codigoPostal: '' }))).toEqual({ codigoPostal: null })
    expect(cambiosDireccion(direccion, payloadDireccion({ ...form, calleDireccion: 'Calle nueva 9' }))).toEqual({ calleDireccion: 'Calle nueva 9' })
  })
  it('rechaza un PATCH vacío o campos protegidos', () => {
    expect(direccionCambioSchema.safeParse({}).success).toBe(false)
    expect(direccionCambioSchema.safeParse({ estado: 'Activo' }).success).toBe(false)
  })
  it.each(['Temporal', 'Negocio'])('admite el código %s sin un catálogo fijo en el cliente', (tipoDireccion) => {
    expect(direccionNuevaSchema.safeParse({ ...payloadDireccion(valoresDireccion(direccion)), tipoDireccion }).success).toBe(true)
  })
  it.each(['', 'x'.repeat(21)])('rechaza un código fuera del contrato: %s', (tipoDireccion) => {
    expect(direccionNuevaSchema.safeParse({ ...payloadDireccion(valoresDireccion(direccion)), tipoDireccion }).success).toBe(false)
  })
  it.each(['', '123456'])('acepta código postal opcional según contrato: %s', (codigoPostal) => {
    expect(direccionFormSchema.safeParse({ ...valoresDireccion(direccion), codigoPostal }).success).toBe(true)
  })
  it.each(['12345', '1234567', 'ABC123'])('rechaza código postal fuera del contrato: %s', (codigoPostal) => {
    expect(direccionFormSchema.safeParse({ ...valoresDireccion(direccion), codigoPostal }).success).toBe(false)
  })
  it('protege la principal e impide promover o modificar inactivas', () => {
    expect(accionesDireccion(direccion)).toEqual({ editar: true, principal: false, baja: false })
    expect(accionesDireccion({ ...direccion, esPrincipal: false })).toEqual({ editar: true, principal: true, baja: true })
    expect(accionesDireccion({ ...direccion, estado: 'Inactivo' })).toEqual({ editar: false, principal: false, baja: false })
  })
})
