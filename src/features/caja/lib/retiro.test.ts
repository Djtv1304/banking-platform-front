import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { mensajeErrorRetiro, montoRequerido } from '@/features/caja/api/caja.api'
import { toApiError } from '@/shared/api'
import { comprobanteRetiroSchema, prevalidacionRetiroSchema } from '@/features/caja/api/retiro.contract'
import { nuevoRegistroUnico } from '@/features/caja/lib/efectivo'
import { armarPresentantes, formularioRetiroSchema, RETIRO_VACIO } from '@/features/caja/lib/retiro'

const valores = new Map([[1, 20], [2, 10], [3, 0.25]])
const presentantes = [{ idCliente: 5, nombre: 'Ana Titular' }, { idCliente: 9, nombre: 'Luis Firmante' }]
const esquema = formularioRetiroSchema(30, presentantes, valores)
const valido = { ...RETIRO_VACIO, monto: '50,25', cantidades: { d1: '2', d2: '1', d3: '1' }, idPresentante: '9', tipoDocumento: 'C', numeroDocumento: '1712345675' }

function errorHttp(status: number, data: unknown) {
  const response = { status, data, headers: {}, config: { headers: new AxiosHeaders() }, statusText: '' } as AxiosResponse
  return new AxiosError('fallo', String(status), undefined, undefined, response)
}

describe('formulario de retiro', () => {
  it('arma el cuerpo de CAJ-11 con el presentante y el documento revisado', () => {
    expect(esquema.parse(valido)).toEqual({
      idCuenta: 30,
      monto: 50.25,
      desglose: [{ idDenominacion: 1, cantidad: 2 }, { idDenominacion: 2, cantidad: 1 }, { idDenominacion: 3, cantidad: 1 }],
      idClientePresentante: 9,
      tipoDocumentoVerificado: 'C',
      numeroDocumentoVerificado: '1712345675',
    })
  })

  it('no acepta a alguien que no es titular ni autorizado', () => {
    const resultado = esquema.safeParse({ ...valido, idPresentante: '77' })
    expect(resultado.success).toBe(false)
    expect(resultado.error?.issues.map(({ path }) => path.join('.'))).toContain('idPresentante')
  })

  it('exige el documento revisado', () => {
    const resultado = esquema.safeParse({ ...valido, tipoDocumento: '', numeroDocumento: '12' })
    expect(resultado.error?.issues.map(({ path }) => path.join('.'))).toEqual(expect.arrayContaining(['tipoDocumento', 'numeroDocumento']))
  })

  it('el desglose es obligatorio y debe sumar el monto', () => {
    const sinPiezas = esquema.safeParse({ ...valido, cantidades: {} })
    expect(sinPiezas.error?.issues[0]).toMatchObject({ path: ['cantidades'], message: 'Ingresa los billetes y monedas que entregas.' })
    const otraSuma = esquema.safeParse({ ...valido, cantidades: { d1: '3' } })
    expect(otraSuma.error?.issues[0].message).toBe('El total del desglose debe coincidir con el monto del retiro.')
  })

  it('paga la redención por el monto autorizado, sin leer el del formulario', () => {
    const pago = formularioRetiroSchema(30, presentantes, valores, { idRedencion: 12, montoAutorizado: 50.25 })
    expect(pago.parse({ ...valido, monto: '999' })).toMatchObject({ idCuenta: 30, monto: 50.25, idRedencion: 12, idClientePresentante: 9 })
    const incompleto = pago.safeParse({ ...valido, cantidades: { d1: '3' }, idPresentante: '' })
    expect(incompleto.error?.issues.map(({ message }) => message)).toEqual([
      'El total del desglose debe coincidir con el monto autorizado.', 'Elige quién cobra.',
    ])
  })
})

describe('quién puede retirar', () => {
  it('pone al titular primero y deja solo los autorizados vigentes, sin repetirlo', () => {
    const lista = armarPresentantes({ idCliente: 5, nombreTitular: 'Ana Titular' }, [
      { idClienteAutorizado: 9, nombreAutorizado: 'Luis Firmante', vigente: true },
      { idClienteAutorizado: 11, nombreAutorizado: 'Ex tutor', vigente: false },
      { idClienteAutorizado: 5, nombreAutorizado: 'Ana Titular', vigente: true },
    ])
    expect(lista).toEqual(presentantes)
  })
})

describe('contrato del retiro', () => {
  it('lee la prevalidación con el disponible y el comprobante con las piezas', () => {
    expect(prevalidacionRetiroSchema.parse({
      tipo: 'Retiro', monto: 50, comision: 0.45, total: 50.45, requiereAutorizacion: false, activaCuenta: false, saldoDisponible: 120,
    }).saldoDisponible).toBe(120)
    expect(comprobanteRetiroSchema.parse({
      idTransaccion: 4, numeroComprobante: 'C-1', tipoTransaccion: 'Retiro', estado: 'Completada', codigoRespuesta: '00',
      monto: 50, comision: 0.45, saldoDisponible: 69.55, denominaciones: [{ idDenominacion: 1, cantidad: 2 }], fechaHoraSistema: null,
    }).denominaciones).toHaveLength(1)
  })

  it('el registro único tiene doce caracteres alfanuméricos', () => {
    expect(nuevoRegistroUnico()).toMatch(/^[A-Z2-7]{12}$/)
  })
})

describe('mensajes del retiro', () => {
  it('con fondos insuficientes dice cuánto se necesita', () => {
    const error = errorHttp(422, { code: 'FONDOS_INSUFICIENTES', detail: 'El disponible no cubre monto y comisión.', montoRequerido: '50.45' })
    expect(montoRequerido(error)).toBe(50.45)
    // El interceptor del cliente ya entrega el error normalizado
    expect(montoRequerido(toApiError(error))).toBe(50.45)
    expect(mensajeErrorRetiro(error, 'registrar el retiro')).toMatch(/^La cuenta no tiene disponible suficiente.*Se necesitan .*50,45/)
  })

  it('explica quién puede retirar y el documento que no coincide', () => {
    expect(mensajeErrorRetiro(errorHttp(422, { code: 'PERSONA_NO_AUTORIZADA', detail: 'x' }), 'registrar el retiro'))
      .toBe('Quien retira debe ser el titular o un autorizado vigente de la cuenta. Si la cuenta es de un menor de edad, retira su representante o tutor autorizado en la cuenta.')
    expect(mensajeErrorRetiro(errorHttp(422, { code: 'DOCUMENTO_NO_COINCIDE', detail: 'x' }), 'registrar el retiro'))
      .toBe('El documento no corresponde a quien retira. Revisa el tipo y el número.')
    // El documento es de la persona pero no está vigente: se actualiza en Clientes, con el mensaje del backend
    expect(mensajeErrorRetiro(errorHttp(422, { code: 'DOCUMENTO_NO_VIGENTE', detail: 'El documento presentado no está vigente. Actualícelo en Clientes.' }), 'registrar el retiro'))
      .toBe('El documento presentado no está vigente. Actualícelo en Clientes.')
    expect(mensajeErrorRetiro(errorHttp(409, { code: 'EFECTIVO_INSUFICIENTE_EN_CAJA', detail: 'x' }), 'registrar el retiro'))
      .toMatch(/no tiene efectivo suficiente/)
  })

  it('lo que no es del retiro sigue con los mensajes de caja', () => {
    expect(mensajeErrorRetiro(errorHttp(403, { code: 'FORBIDDEN', detail: 'x' }), 'registrar el retiro')).toBe('Tu rol no tiene permiso para registrar el retiro.')
  })
})
