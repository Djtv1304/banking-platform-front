import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { post: vi.fn() },
}))

import { ApiError, apiClient } from '@/shared/api'
import { mensajeErrorReverso, solicitarReverso } from '@/features/caja/api/caja.api'
import { tieneComprobante } from '@/features/caja/lib/formato'
import { efectivoDeMovimiento, efectivoDeTransaccion, efectivoReversible, formularioReversoSchema, puedeSolicitarReverso, REVERSO_VACIO } from '@/features/caja/lib/reverso'
import { marcarReversoSolicitado, olvidarReversosSolicitados, solicitudReverso } from '@/features/caja/store/reversos-solicitados.store'

/** E7-08 (#405) · Solicitud del reverso de una operación de ventanilla */
const post = vi.mocked(apiClient.post)
const valores = new Map([[2, 10], [3, 5]])
const rutas = (schema: ReturnType<typeof formularioReversoSchema>, campos: Partial<typeof REVERSO_VACIO>) =>
  schema.safeParse({ ...REVERSO_VACIO, ...campos }).error?.issues.map(({ path }) => path.join('.'))

it('envía el código del motivo seleccionado al solicitar un reverso supervisado', async () => {
  post.mockResolvedValue({
    status: 202,
    data: { idSolicitud: 13, estado: 'Pendiente', requiereAprobacion: true },
  })
  await solicitarReverso(23, { motivo: 'Error de digitación', codigoMotivo: 'DIGITACION' })
  expect(post).toHaveBeenCalledWith('/api/v1/transacciones/23/reverso', {
    motivo: 'Error de digitación',
    codigoMotivo: 'DIGITACION',
  })
})

beforeEach(() => {
  post.mockReset()
  olvidarReversosSolicitados()
})

describe('qué se reversa', () => {
  it('la jornada ofrece el reverso solo para un aporte original que sigue vigente', () => {
    const aporte = { tipoTransaccion: 'Aporte_Certificado', estadoTransaccion: 'Completada', tipoOperacion: 'Normal' }
    expect(efectivoReversible(aporte, 'DEPOSITO')).toBe('entrega')
    expect(efectivoReversible({ ...aporte, estadoTransaccion: 'Reversada' }, 'DEPOSITO')).toBeNull()
    expect(efectivoReversible({ ...aporte, tipoOperacion: 'Reverso' }, 'DEPOSITO')).toBeNull()
    expect(efectivoReversible({ tipoTransaccion: 'Redencion_Certificado' }, 'RETIRO')).toBeNull()
  })

  it('el depósito y el aporte devuelven piezas; el retiro las recibe; la transferencia no mueve efectivo', () => {
    expect(efectivoDeTransaccion('Deposito')).toBe('entrega')
    expect(efectivoDeTransaccion('Aporte_Certificado')).toBe('entrega')
    expect(efectivoDeTransaccion('Retiro')).toBe('recibe')
    expect(efectivoDeTransaccion('Transferencia_Enviada')).toBe('ninguna')
  })

  it('la redención, el pago de crédito y los demás tipos no se ofrecen', () => {
    for (const tipo of ['Redencion_Certificado', 'Pago_Credito', 'Transferencia_Recibida', 'Cobro_Comision', null, undefined]) {
      expect(efectivoDeTransaccion(tipo)).toBeNull()
    }
  })

  it('en la jornada solo el depósito y el retiro, no sus reversos ni otros movimientos', () => {
    expect(efectivoDeMovimiento(' deposito ')).toBe('entrega')
    expect(efectivoDeMovimiento('RETIRO')).toBe('recibe')
    for (const codigo of ['REVERSO_DEPOSITO', 'REVERSO_RETIRO', 'DOTACION', 'PAGO', null]) expect(efectivoDeMovimiento(codigo)).toBeNull()
  })

  it('pide a la vez el rol de ventanilla y el permiso trx-reversar', () => {
    expect(puedeSolicitarReverso(['CAJERO'], ['trx-reversar'])).toBe(true)
    expect(puedeSolicitarReverso(['supervisor'], ['trx-reversar'])).toBe(true)
    expect(puedeSolicitarReverso(['CAJERO'], [])).toBe(false)
    expect(puedeSolicitarReverso(['ADMIN', 'AUDITOR'], ['trx-reversar'])).toBe(false)
    expect(puedeSolicitarReverso(undefined, undefined)).toBe(false)
  })

  it('el comprobante del reverso aparece en la jornada con el id del espejo', () => {
    expect(tieneComprobante({ idTransaccion: 91, codigoTipoMovimiento: 'REVERSO_DEPOSITO' }, [])).toBe(true)
    expect(tieneComprobante({ idTransaccion: 92, codigoTipoMovimiento: 'REVERSO_RETIRO' }, [])).toBe(true)
    expect(tieneComprobante({ idTransaccion: null, codigoTipoMovimiento: 'REVERSO_RETIRO' }, [])).toBe(false)
  })
})

describe('formulario', () => {
  it('el efectivo lleva el motivo recortado y las piezas que suman el monto de la original', () => {
    const schema = formularioReversoSchema(25, 'entrega', valores)
    expect(schema.parse({ motivo: '  Cuenta equivocada ', cantidades: { d2: '2', d3: '1' } })).toEqual({
      motivo: 'Cuenta equivocada',
      desglose: [{ idDenominacion: 2, cantidad: 2 }, { idDenominacion: 3, cantidad: 1 }],
    })
  })

  it('exige el motivo y que el desglose sume el monto', () => {
    const schema = formularioReversoSchema(25, 'recibe', valores)
    expect(rutas(schema, { motivo: '  ', cantidades: { d2: '2', d3: '1' } })).toEqual(['motivo'])
    expect(rutas(schema, { motivo: 'x', cantidades: {} })).toEqual(['cantidades'])
    expect(schema.safeParse({ motivo: 'x', cantidades: { d2: '2' } }).error?.issues[0].message).toBe(
      'El total del desglose debe ser el monto de la operación que se reversa.',
    )
    expect(rutas(schema, { motivo: 'a'.repeat(301), cantidades: { d2: '2', d3: '1' } })).toEqual(['motivo'])
  })

  it('el texto dice si las piezas se devuelven o se reciben', () => {
    const vacio = (efectivo: 'entrega' | 'recibe') => formularioReversoSchema(10, efectivo, valores).safeParse({ motivo: 'x', cantidades: {} }).error?.issues[0].message
    expect(vacio('entrega')).toBe('Ingresa los billetes y monedas que devuelves al cliente.')
    expect(vacio('recibe')).toBe('Ingresa los billetes y monedas que el cliente devuelve.')
  })

  it('la transferencia no envía desglose aunque queden cantidades escritas', () => {
    expect(formularioReversoSchema(40, 'ninguna', valores).parse({ motivo: 'Destino equivocado', cantidades: { d2: '4' } })).toEqual({ motivo: 'Destino equivocado' })
  })
})

describe('solicitud (TRX-03)', () => {
  it('envía el motivo y el desglose y devuelve la solicitud pendiente', async () => {
    post.mockResolvedValue({ status: 202, data: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true } })
    const solicitud = { motivo: 'Cuenta equivocada', desglose: [{ idDenominacion: 2, cantidad: 2 }] }
    await expect(solicitarReverso(41, solicitud)).resolves.toEqual({ idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true })
    expect(post).toHaveBeenCalledWith('/api/v1/transacciones/41/reverso', solicitud)
  })

  it('otra respuesta que no sea el 202 de aprobación no se da por buena', async () => {
    post.mockResolvedValue({ status: 201, data: { idTransaccion: 42 } })
    const error = await solicitarReverso(41, { motivo: 'x' }).catch((e: unknown) => e)
    expect(mensajeErrorReverso(error)).toContain('Consulta Aprobaciones antes de volver a intentarlo')
  })

  it('recuerda la solicitud de la transacción durante la sesión', () => {
    expect(solicitudReverso(41)).toBeUndefined()
    marcarReversoSolicitado(41, 77)
    marcarReversoSolicitado(43, 78)
    expect(solicitudReverso(41)).toBe(77)
    expect(solicitudReverso(43)).toBe(78)
    olvidarReversosSolicitados()
    expect(solicitudReverso(41)).toBeUndefined()
  })
})

describe('mensajes', () => {
  const mensaje = (code: string, status = 409, detail = 'x') => mensajeErrorReverso(new ApiError(detail, status, code))

  it('dice qué hacer con cada rechazo', () => {
    expect(mensaje('SOLICITUD_YA_PENDIENTE')).toContain('Consúltalo en Aprobaciones')
    expect(mensaje('YA_REVERSADA')).toBe('Esta operación ya fue reversada.')
    expect(mensaje('JORNADA_REQUERIDA')).toContain('jornada de caja abierta')
    expect(mensaje('DESGLOSE_REVERSO_INVALIDO', 422)).toContain('monto de la operación')
    expect(mensaje('SALDO_INSUFICIENTE_REVERSO')).toContain('saldo disponible')
    expect(mensaje('CANCELACION_EFECTIVO_VIGENTE')).toContain('reversar ese pago')
    expect(mensaje('PIEZAS_INSUFICIENTES')).toBe('Tu ventanilla no tiene esos billetes y monedas. Revisa las cantidades.')
    expect(mensaje('FUNCION_NO_DISPONIBLE', 404)).toBe('El reverso de operaciones todavía no está habilitado.')
    expect(mensaje('INVENTARIO_DENOMINACIONES_PENDIENTE', 503)).toBe('El reverso de operaciones todavía no está habilitado.')
  })

  it('un tipo no reversable muestra la causa que da el backend', () => {
    expect(mensaje('REVERSO_NO_SOPORTADO', 409, 'La cuenta ya tiene una liquidación de aportes aprobada.')).toBe('La cuenta ya tiene una liquidación de aportes aprobada.')
  })

  it('sin respuesta clara no invita a repetir a ciegas', () => {
    expect(mensajeErrorReverso(new ApiError('x', null, 'ERROR_RED'))).toContain('No pudimos confirmar si la solicitud de reverso quedó registrada')
    expect(mensaje('ERROR', 500)).toContain('Consulta Aprobaciones')
  })
})
