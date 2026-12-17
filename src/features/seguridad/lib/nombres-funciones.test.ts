import { describe, expect, it } from 'vitest'
import { moduloOriginal, motivoProteccionBase, nombreFuncion, nombreModulo, coincideBusquedaFuncion } from '@/features/seguridad/lib/nombres-funciones'

describe('nombre de función', () => {
  it('traduce solo el nombre original conocido', () => {
    expect(nombreFuncion('clientes.registrar', 'Registrar cliente', 'en')).toBe('Register client')
    expect(nombreFuncion('clientes.archivos.alta', 'Adjuntar documentos al alta de clientes', 'en')).toBe('Attach documents during client registration')
    expect(nombreFuncion('tarjetas.aprobarSolicitud', 'Resolver solicitudes de tarjeta', 'en')).toBe('Resolve card requests')
    expect(nombreFuncion('tarjetas.aprobarDesbloqueo', 'Autorizar desbloqueo de tarjeta', 'en')).toBe('Authorize card unlock')
    expect(moduloOriginal('clientes.registrar', 'Clientes')).toBe(true)
    expect(moduloOriginal('clientes.registrar', 'Caja personalizada')).toBe(false)
    expect(motivoProteccionBase('usuarios.administrar', 'La asignación inicial de esta función está protegida.')).toBe(true)
    expect(motivoProteccionBase('funcion.desconocida', 'La asignación inicial de esta función está protegida.')).toBe(false)
  })
  it('conserva el nombre recibido aunque el identificador sea conocido', () => {
    expect(nombreFuncion('clientes.registrar', 'Nombre personalizado ñ', 'en')).toBe('Nombre personalizado ñ')
  })
})

 it('busca etiquetas inglesas y originales, sin perder personalizaciones al filtrar', () => {
   const funcion = { id: 'clientes.consultar', nombre: 'Consultar clientes', modulo: 'Clientes' }
   const localize = (texto: string) => texto === 'Clientes' ? 'Clients' : texto
   expect(nombreModulo([funcion], 'Clientes', localize)).toBe('Clients')
   expect(coincideBusquedaFuncion(funcion, 'Clients', 'en', 'Clients')).toBe(true)
   expect(coincideBusquedaFuncion(funcion, 'Clients', 'en', 'Consultar')).toBe(true)
   expect(coincideBusquedaFuncion(funcion, 'Clients', 'es', 'Find clients')).toBe(false)
   const catalogo = [funcion, { id: 'qa.personalizada', nombre: 'Guardar', modulo: 'Clientes' }]
   expect(nombreModulo(catalogo, 'Clientes', localize)).toBe('Clientes')
   expect(nombreFuncion('qa.personalizada', 'Guardar', 'en')).toBe('Guardar')
 })
