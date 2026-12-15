import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { ApiError } from '@/shared/api'
import { mensajeErrorAporte, mensajeErrorDeposito, mensajeErrorRedencion, mensajeSolicitudFallida } from '@/features/caja/api/caja.api'
import { depositoInicial, formularioDepositoSchema, nombreDepositante, RECHAZOS_DEPOSITANTE, rechazoEnCampo, TERCERO } from '@/features/caja/lib/deposito'

/** E7-03 · Quien entrega el efectivo en un depósito, aporte o cobro: titular, autorizado vigente o tercero */
const cuenta = { idCuenta: 5, idCliente: 9 }
const presentantes = [{ idCliente: 9, nombre: 'Titular QA' }, { idCliente: 11, nombre: 'Autorizada QA' }]
const valores = new Map([[2, 10]])
const base = { ...depositoInicial(cuenta), monto: '20', cantidades: { d2: '2' } }
const schema = formularioDepositoSchema(cuenta, presentantes, valores)
const documento = { tipoDocumento: 'CED', numeroDocumento: 'TEST000123' }
const errores = (campos: Partial<typeof base>) => schema.safeParse({ ...base, ...campos }).error?.issues.map(({ path }) => path[0])

describe('depositante', () => {
  it('el titular sin documento va como antes, por su cliente', () => {
    expect(schema.parse(base).depositante).toEqual({ rol: 'Titular', idCliente: 9 })
  })

  it('el titular con su documento lo envía para que el comprobante muestre el saldo', () => {
    expect(schema.parse({ ...base, ...documento }).depositante).toEqual({ rol: 'Titular', idCliente: 9, ...documento })
  })

  it('el documento del titular va completo o no va', () => {
    expect(errores({ tipoDocumento: 'CED' })).toEqual(['numeroDocumento'])
    expect(errores({ numeroDocumento: 'TEST000123' })).toEqual(['tipoDocumento'])
  })

  it('el autorizado vigente va por su cliente y con su documento obligatorio', () => {
    expect(errores({ persona: '11' })).toEqual(['tipoDocumento', 'numeroDocumento'])
    expect(schema.parse({ ...base, persona: '11', ...documento }).depositante).toEqual({ rol: 'Autorizado', idCliente: 11, ...documento })
  })

  it('no acepta a quien no es titular ni autorizado vigente', () => {
    expect(errores({ persona: '77', ...documento })).toEqual(['persona'])
    expect(errores({ persona: '' })).toEqual(['persona'])
  })

  it('el tercero va con su nombre y documento', () => {
    expect(errores({ persona: TERCERO })).toEqual(['tipoDocumento', 'numeroDocumento', 'nombre'])
    expect(schema.parse({ ...base, persona: TERCERO, nombre: 'Persona QA', ...documento }).depositante)
      .toEqual({ rol: 'Tercero', nombre: 'Persona QA', ...documento })
  })

  it('la declaración es opcional: se envía solo si se escribe, sin espacios sobrantes', () => {
    expect(schema.parse(base)).not.toHaveProperty('declaracionOrigenFondos')
    expect(schema.parse({ ...base, declaracion: '  Venta de vehículo  ' }).declaracionOrigenFondos).toBe('Venta de vehículo')
    expect(errores({ declaracion: 'abc' })).toEqual(['declaracion'])
  })

  it('el nombre para el resumen sale de la lista o del tercero', () => {
    expect(nombreDepositante({ rol: 'Autorizado', idCliente: 11, ...documento }, presentantes)).toBe('Autorizada QA')
    expect(nombreDepositante({ rol: 'Titular', idCliente: 9 }, presentantes)).toBe('Titular QA')
    expect(nombreDepositante({ rol: 'Tercero', nombre: 'Persona QA', ...documento }, presentantes)).toBe('Persona QA')
  })
})

describe('rechazos por quien entrega el efectivo', () => {
  const rechazo = (code: string) => new ApiError('detalle del backend', 422, code)

  it('al prevalidar se muestran junto al campo que se corrige', () => {
    expect(RECHAZOS_DEPOSITANTE.PERSONA_NO_AUTORIZADA.campo).toBe('persona')
    expect(RECHAZOS_DEPOSITANTE.DOCUMENTO_NO_COINCIDE.campo).toBe('numeroDocumento')
    expect(RECHAZOS_DEPOSITANTE.DECLARACION_ORIGEN_FONDOS_REQUERIDA.campo).toBe('declaracion')
  })

  it('DOCUMENTO_NO_VIGENTE va al campo del documento con el mensaje del backend, en la revisión y al confirmar', () => {
    const noVigente = new ApiError('El documento presentado no está vigente. Actualícelo en Clientes.', 422, 'DOCUMENTO_NO_VIGENTE')
    expect(rechazoEnCampo(noVigente)).toEqual({ campo: 'numeroDocumento', mensaje: noVigente.message })
    expect(rechazoEnCampo(rechazo('DOCUMENTO_NO_COINCIDE'))).toBe(RECHAZOS_DEPOSITANTE.DOCUMENTO_NO_COINCIDE)
    expect(rechazoEnCampo(rechazo('FONDOS_INSUFICIENTES'))).toBeUndefined()
    expect(mensajeErrorDeposito(noVigente, 'registrar el depósito', true)).toBe(noVigente.message)
    expect(mensajeErrorAporte(noVigente, 'registrar el aporte', true)).toBe(noVigente.message)
    expect(mensajeErrorRedencion(noVigente, 'pagar la redención', true)).toBe(noVigente.message)
  })

  it.each(Object.keys(RECHAZOS_DEPOSITANTE))('al confirmar %s tiene un mensaje propio en depósito y aporte', (code) => {
    const deposito = mensajeErrorDeposito(rechazo(code), 'registrar el depósito', true)
    expect(deposito).not.toBe('detalle del backend')
    expect(mensajeErrorAporte(rechazo(code), 'registrar el aporte', true)).toBe(deposito)
  })

  it('en el aporte habla de quien entrega y en el pago de la redención de quien cobra', () => {
    expect(mensajeErrorAporte(rechazo('PERSONA_NO_AUTORIZADA'), 'registrar el aporte')).toMatch(/^Quien entrega el efectivo ya no es un autorizado vigente/)
    expect(mensajeErrorRedencion(rechazo('PERSONA_NO_AUTORIZADA'), 'registrar el pago')).toMatch(/^Quien cobra debe ser/)
  })
})

describe('solicitud Fallida por la persona o la declaración', () => {
  const fallida = (codigoError: string) => ({ idSolicitud: 7, estado: 'Fallida' as const, codigoError })

  it('explica que el monto pasó a exigir la declaración y pide incluirla', () => {
    expect(mensajeSolicitudFallida(fallida('DECLARACION_ORIGEN_FONDOS_REQUERIDA'), 'aporte'))
      .toBe('Mientras se aprobaba la solicitud, el monto pasó a exigir una declaración de origen de fondos. El aporte no se registró: haz uno nuevo e incluye la declaración.')
  })

  it('explica que el documento dejó de estar vigente', () => {
    expect(mensajeSolicitudFallida(fallida('DOCUMENTO_NO_VIGENTE'), 'depósito')).toMatch(/dejó de estar vigente.*Actualízalo en Clientes\. El depósito no se registró: haz uno nuevo\.$/)
  })

  it('explica que el autorizado dejó de estar vigente', () => {
    expect(mensajeSolicitudFallida(fallida('PERSONA_NO_AUTORIZADA'), 'depósito')).toMatch(/dejó de ser un autorizado vigente.*El depósito no se registró: haz uno nuevo\.$/)
  })
})
