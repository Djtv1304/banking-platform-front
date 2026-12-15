import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiClient } from '@/shared/api'
import { aClienteCreate, errorRegistro, registrarCliente, reincorporarCliente } from '@/features/clientes/api/registro-cliente'
import { actividadSchema, DATOS_CLIENTE_VACIOS, datosClienteSchema, direccionesSchema } from '@/features/clientes/schemas/registro-cliente.schema'

const entrada = { ...DATOS_CLIENTE_VACIOS, identificacion: '1710034065', nombres: 'María', apellidos: 'Prueba', fechaNacimiento: '1992-05-14', genero: 'F', estadoCivil: 'UNION_HECHO', telefonoCelular: '991234567', email: 'maria@example.test' }
const direccion = { tipoDireccion: 'CORRESPONDENCIA', codigoPais: 'COL', provincia: 'Cundinamarca', idCiudad: '3', sector: '', calleDireccion: 'Calle de prueba 123', referenciaUbicacion: 'Frente al parque', codigoPostal: '', esPrincipal: true }
const registro = {
  cliente: { ...datosClienteSchema.parse(entrada), ...actividadSchema.parse({ idActividadEconomica: '1', consentimientoDatos: true }) },
  direcciones: direccionesSchema.parse({ direcciones: [direccion] }).direcciones,
}
// E5-06: el alta y la reincorporación llevan la verificación de antecedentes
const riesgo = { esPEP: false, antecedentes: [], observaciones: null }
const alta = { ...registro, riesgo }
const evaluacionRiesgo = { estado: 'REGISTRADA', resultado: 'Aprobado', idSolicitud: null, codigo: null }
const respuesta = { ...aClienteCreate(registro), idCliente: 2001, estado: 'Activo', nombreComercial: null, fechaRegistro: '2026-11-09T18:00:00Z', direcciones: [{ ...aClienteCreate(registro).direccion, idDireccion: 1 }], evaluacionRiesgo }
afterEach(() => vi.restoreAllMocks())

describe('C-01 · adaptación al contrato', () => {
  it('envía un body plano Natural/C con una principal y conserva país extranjero', () => {
    const payload = aClienteCreate(registro)
    expect(payload).toMatchObject({ tipoCliente: 'Natural', tipoDocumento: 'C', estadoCivil: 'Union Libre', telefonoCelular: '+593991234567', direccion: { codigoPais: 'COL', idCiudad: 3, tipoDireccion: 'Correspondencia', esPrincipal: true } })
    for (const campo of ['cliente', 'direcciones', 'estado', 'creadoPor', 'fechaRegistro', 'fechaConsentimiento', 'idCliente']) expect(payload).not.toHaveProperty(campo)
    expect(payload.direccion).not.toHaveProperty('provincia')
  })
  it('no inventa datos para empresas', () => {
    expect(() => aClienteCreate({ ...registro, cliente: { ...registro.cliente, tipoCliente: 'JURIDICO' } })).toThrow('empresas')
  })
  it.each([[], [...registro.direcciones, ...registro.direcciones], [{ ...registro.direcciones[0], esPrincipal: false }]].map((direcciones) => ({ direcciones })))('no pierde ni guarda parcialmente direcciones', ({ direcciones }) => {
    expect(() => aClienteCreate({ ...registro, direcciones })).toThrow('principal')
  })
  it('rechaza valores de género o dirección no admitidos por backend', () => {
    expect(() => aClienteCreate({ ...registro, cliente: { ...registro.cliente, genero: 'O' } })).toThrow()
    expect(() => aClienteCreate({ ...registro, direcciones: [{ ...registro.direcciones[0], tipoDireccion: 'NEGOCIO' }] })).toThrow()
  })
  it('el formulario limita el alta a una dirección y conserva su país', () => {
    expect(direccionesSchema.safeParse({ direcciones: [direccion, direccion] }).success).toBe(false)
    expect(registro.direcciones[0].codigoPais).toBe('COL')
  })
})

describe('C-01 · confirmación de guardado', () => {
  it('confirma el alta, sus adjuntos y el respaldo del tutor en una sola operación', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 201, data: respuesta })
    const tramite = '6df25b7f-3065-44d8-8713-9f097352c4d7'
    const adjuntos = ['48988ffe-f62b-4ea8-91e9-4881e5770ad6']
    const respaldoTutor = adjuntos[0]
    await expect(registrarCliente(alta, { tramite, adjuntos, respaldoTutor })).resolves.toMatchObject({ idCliente: 2001 })
    expect(post).toHaveBeenCalledExactlyOnceWith(`/api/v1/clientes/alta-temporal/${tramite}/confirmacion`, {
      cliente: aClienteCreate(alta), adjuntos, respaldoTutor,
    })
  })
  it('registra la empresa en Pendiente con constancias y sin evaluación en el alta', async () => {
    const empresa = {
      fechaConstitucion: '2020-01-01',
      representacion: { fechaEfectiva: '2026-11-09', minimoFirmantes: 2, obligatorios: [4], representantes: [] },
      consentimientoEmpresarial: { versionTexto: 'QA-v1', firmas: [] },
    }
    const cliente = {
      ...registro.cliente, tipoCliente: 'JURIDICO' as const, identificacion: '1790000000001',
      razonSocial: 'Empresa ficticia', fechaNacimiento: null, nombres: null,
      apellidos: null, genero: null, estadoCivil: null,
    }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 201, data: {
      ...respuesta, tipoCliente: 'Juridico', tipoDocumento: 'R', estado: 'Pendiente',
      identificacion: cliente.identificacion, razonSocial: cliente.razonSocial, fechaNacimiento: null,
      evaluacionRiesgo: { estado: 'NO_REGISTRADA', codigo: 'EVALUAR_DESDE_FICHA', resultado: null, idSolicitud: null },
    } })
    expect(await registrarCliente({ ...registro, cliente, empresa })).toMatchObject({
      estado: 'Pendiente', evaluacionRiesgo: { codigo: 'EVALUAR_DESDE_FICHA' },
    })
    expect(post.mock.calls[0][1]).toMatchObject({ ...empresa, tipoCliente: 'Juridico', tipoDocumento: 'R' })
    expect(post.mock.calls[0][1]).not.toHaveProperty('riesgo')
  })
  it('registra pasaporte como P sin alterar el número ni la dirección extranjera', async () => {
    const conPasaporte = { ...alta, cliente: { ...registro.cliente, tipoDocumento: 'PASAPORTE', identificacion: 'AB1234567' } }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 201, data: { ...respuesta, tipoDocumento: 'P', identificacion: 'AB1234567' } })
    expect(await registrarCliente(conPasaporte)).toMatchObject({ tipoDocumento: 'P', identificacion: 'AB1234567' })
    expect(post.mock.calls[0][1]).toMatchObject({ tipoDocumento: 'P', identificacion: 'AB1234567', codigoPaisNacionalidad: 'ECU', direccion: { codigoPais: 'COL' } })
  })
  it('rechaza una respuesta que cambia el tipo de documento enviado', async () => {
    const conPasaporte = { ...alta, cliente: { ...registro.cliente, tipoDocumento: 'PASAPORTE', identificacion: 'AB1234567' } }
    vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 201, data: { ...respuesta, identificacion: 'AB1234567', tipoDocumento: 'C' } })
    await expect(registrarCliente(conPasaporte)).rejects.toMatchObject({ code: 'registro_sin_confirmar' })
  })
  it('envía un solo POST con la verificación y usa id, estado y evaluación del servidor', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 201, data: respuesta })
    expect(await registrarCliente(alta)).toMatchObject({ idCliente: 2001, estado: 'Activo', evaluacionRiesgo })
    expect(post).toHaveBeenCalledExactlyOnceWith('/api/v1/clientes', aClienteCreate(alta))
    expect(post.mock.calls[0][1]).toMatchObject({ riesgo })
  })
  it('no registra sin la verificación de antecedentes', async () => {
    const post = vi.spyOn(apiClient, 'post')
    await expect(registrarCliente(registro)).rejects.toMatchObject({ code: 'RIESGO_REQUERIDO' })
    expect(post).not.toHaveBeenCalled()
  })
  it('no anuncia éxito si falta el resultado de la verificación', async () => {
    const { evaluacionRiesgo: _omitida, ...sinEvaluacion } = respuesta
    void _omitida
    vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 201, data: sinEvaluacion })
    await expect(registrarCliente(alta)).rejects.toMatchObject({ code: 'registro_sin_confirmar' })
  })
  it.each([[201, '<html>'], [200, respuesta], [201, { ...respuesta, identificacion: 'otra' }], [201, { ...respuesta, idCliente: 0 }]])('no anuncia éxito sin confirmación válida', async (status, data) => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({ status, data })
    await expect(registrarCliente(alta)).rejects.toMatchObject({ code: 'registro_sin_confirmar' })
  })
  it('conserva el conflicto de duplicado sin repetir POST', async () => {
    const post = vi.spyOn(apiClient, 'post').mockRejectedValue(new ApiError('Duplicado', 409, 'CLIENTE_DUPLICADO'))
    await expect(registrarCliente(alta)).rejects.toMatchObject({ status: 409, code: 'CLIENTE_DUPLICADO' })
    expect(post).toHaveBeenCalledTimes(1)
    expect(errorRegistro(new ApiError('', 409, 'CLIENTE_DUPLICADO'))).toContain('Ya existe')
  })
  it('distingue permisos y guardado incierto', () => {
    expect(errorRegistro(new ApiError('', 403, 'SIN_PERMISO'))).toContain('ASESOR o ADMIN')
    expect(errorRegistro(new ApiError('', null, 'network_error'))).toContain('Consulta la identificación antes de reenviar')
  })
  it('no envía datos que no cumplen el contrato ni confunde validación con fallo de red', async () => {
    expect.assertions(3)
    const post = vi.spyOn(apiClient, 'post')
    try { aClienteCreate({ ...registro, cliente: { ...registro.cliente, consentimientoDatos: false } }) } catch (error) {
      expect(errorRegistro(error)).toContain('No se envió el registro')
    }
    await expect(registrarCliente({ ...alta, cliente: { ...registro.cliente, genero: 'O' } })).rejects.toThrow()
    expect(post).not.toHaveBeenCalled()
  })
})

describe('C-01 / E5-05 · reincorporar cliente eliminado', () => {
  const respuesta202 = { idSolicitud: 305, estado: 'Pendiente' as const, requiereAprobacion: true as const }

  it('envía el mismo cuerpo que el alta a /api/v1/clientes/reincorporaciones', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 202, data: respuesta202 })
    const resultado = await reincorporarCliente(alta)
    expect(resultado).toEqual(respuesta202)
    expect(post).toHaveBeenCalledExactlyOnceWith('/api/v1/clientes/reincorporaciones', aClienteCreate(alta))
    expect(post.mock.calls[0][1]).toHaveProperty('riesgo')
  })

  it('no solicita la reincorporación sin la verificación de antecedentes', async () => {
    const post = vi.spyOn(apiClient, 'post')
    await expect(reincorporarCliente(registro)).rejects.toMatchObject({ code: 'RIESGO_REQUERIDO' })
    expect(post).not.toHaveBeenCalled()
  })

  it('acepta directamente el payload validado del alta', async () => {
    const payload = aClienteCreate(alta)
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 202, data: respuesta202 })
    const resultado = await reincorporarCliente(payload)
    expect(resultado).toEqual(respuesta202)
    expect(post).toHaveBeenCalledExactlyOnceWith('/api/v1/clientes/reincorporaciones', payload)
  })

  it.each([
    [200, respuesta202],
    [201, respuesta202],
    [202, '<html></html>'],
    [202, { idSolicitud: 0, estado: 'Pendiente', requiereAprobacion: true }],
    [202, { idSolicitud: 305, estado: 'Activo', requiereAprobacion: true }],
    [202, { idSolicitud: 305, estado: 'Pendiente', requiereAprobacion: false }],
    [202, {}],
  ])('rechaza respuesta 202 inválida o status distinto con error respuesta_invalida (%s, %j)', async (status, data) => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({ status, data })
    await expect(reincorporarCliente(alta)).rejects.toMatchObject({
      code: 'respuesta_invalida',
      status,
    })
  })

  it.each([
    ['CLIENTE_ELIMINADO', 'eliminada'],
    ['CLIENTE_NO_ELIMINADO', 'no está eliminado'],
    ['CLIENTE_NO_ENCONTRADO', 'No se encontró'],
    ['DATOS_NO_COINCIDEN', 'no coincide con el registrado'],
    ['REINCORPORACION_PENDIENTE', 'reincorporación pendiente'],
  ])('errorRegistro devuelve mensaje legible para código %s', (code, textoEsperado) => {
    expect(errorRegistro(new ApiError('', 409, code))).toContain(textoEsperado)
  })
})
