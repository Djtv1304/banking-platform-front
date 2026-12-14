import { describe, expect, it, vi } from 'vitest'

// El barril de bóveda trae sus páginas, que leen el tema del navegador
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { ApiError } from '@/shared/api'
import { mensajeErrorCaja, mensajeErrorDotacionSupervisor, solicitudDeOtroSupervisor } from '@/features/caja/api/caja.api'
import { formatearMonto } from '@/features/caja/lib/formato'
import { rechazarDotacionSchema, solicitarDotacionSchema, solicitudDotacionSchema } from '@/features/caja/api/caja.contract'
import type { SolicitudDotacion } from '@/features/caja/api/caja.contract'
import { armarDesglose, totalDesglose } from '@/features/boveda'
import {
  claveParaEnvio,
  dotacionFormSchema,
  estadoSolicitud,
  motivoSinAcciones,
  pendientesPorConfirmar,
  piezasInsuficientes,
  tipoDotacionSiguiente,
} from '@/features/caja/lib/dotacion'

const FORM = { idBoveda: '4', autorizadoPor: '12', observacion: '', cantidades: { d2: '10', d1: '1.000', d5: '' } }

describe('solicitud de dotación', () => {
  it('arma el body que espera el backend: desglose ordenado, sin piezas vacías ni observación en blanco', () => {
    const body = dotacionFormSchema('INICIAL').parse(FORM)
    expect(body).toEqual({
      idBoveda: 4,
      autorizadoPor: 12,
      tipoDotacion: 'INICIAL',
      desglose: [
        { idDenominacion: 1, cantidad: 1000 },
        { idDenominacion: 2, cantidad: 10 },
      ],
    })
    expect(solicitarDotacionSchema.safeParse(body).success).toBe(true)
  })

  it('pide bóveda, supervisor y al menos una pieza', () => {
    const result = dotacionFormSchema('ADICIONAL').safeParse({ idBoveda: '', autorizadoPor: '', observacion: '', cantidades: {} })
    expect(result.success).toBe(false)
    const rutas = result.error?.issues.map((issue) => issue.path.join('.'))
    expect(rutas).toEqual(expect.arrayContaining(['idBoveda', 'autorizadoPor', 'cantidades']))
  })

  it('rechaza cantidades que no son enteras o pasan el máximo del backend', () => {
    const result = dotacionFormSchema('ADICIONAL').safeParse({ ...FORM, cantidades: { d1: '2,5', d2: '100001' } })
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['cantidades.d1', 'cantidades.d2'])
  })

  it('el body es estricto: un campo de más daría 400', () => {
    const body = { idBoveda: 1, autorizadoPor: 2, tipoDotacion: 'INICIAL', desglose: [{ idDenominacion: 1, cantidad: 1 }] }
    expect(solicitarDotacionSchema.safeParse(body).success).toBe(true)
    expect(solicitarDotacionSchema.safeParse({ ...body, monto: 20 }).success).toBe(false)
  })

  it('suma en centavos y marca lo que la bóveda no tiene', () => {
    const desglose = armarDesglose({ d1: '3', d9: '3' })
    expect(totalDesglose(desglose, new Map([[1, 0.1], [9, 20]]))).toBe(60.3)
    expect(piezasInsuficientes(desglose, { denominaciones: [{ idDenominacion: 1, cantidadActual: 5 }] })).toEqual([{ idDenominacion: 9, cantidad: 3 }])
  })

  it('la primera es inicial; con una inicial pendiente o dotaciones recibidas, adicional', () => {
    expect(tipoDotacionSiguiente(0, [])).toBe('INICIAL')
    expect(tipoDotacionSiguiente(0, [{ tipoDotacion: 'INICIAL', estado: 'RECHAZADA' }])).toBe('INICIAL')
    expect(tipoDotacionSiguiente(0, [{ tipoDotacion: 'INICIAL', estado: 'PENDIENTE' }])).toBe('ADICIONAL')
    expect(tipoDotacionSiguiente(1, [])).toBe('ADICIONAL')
  })

  it('reusa la clave de idempotencia solo si el body no cambió', () => {
    const body = dotacionFormSchema('INICIAL').parse(FORM)
    const primera = claveParaEnvio(null, body)
    expect(claveParaEnvio(primera, body).clave).toBe(primera.clave)
    expect(claveParaEnvio(primera, { ...body, autorizadoPor: 13 }).clave).not.toBe(primera.clave)
  })

  it('lee la solicitud del backend y un estado desconocido no tumba la lista', () => {
    const solicitud = solicitudDotacionSchema.parse({
      idSolicitud: 3,
      idJornada: 7,
      idBoveda: 4,
      idAgencia: '001',
      idFechaContable: 20261202,
      solicitadoPor: 5,
      autorizadoPor: 12,
      fechaSolicitud: '2026-12-02T08:05:00-05:00',
      tipoDotacion: 'INICIAL',
      desglose: [{ idDenominacion: 1, cantidad: 10 }],
      monto: 200,
      observacion: null,
      estado: 'RECHAZADA',
      resueltoPor: 12,
      fechaResolucion: '2026-12-02T08:10:00-05:00',
      motivo: 'PRUEBA',
      idDotacionCaja: null,
    })
    expect(estadoSolicitud(solicitud.estado).texto).toBe('Rechazada')
    expect(estadoSolicitud('OTRO')).toEqual({ texto: 'OTRO', tono: 'neutro' })
  })

  it('sin respuesta clara dice que reenviar no duplica; los códigos dicen qué hacer', () => {
    const texto = 'No pudimos confirmar si la solicitud se envió.'
    expect(mensajeErrorCaja(new ApiError('Network Error', null, 'network'), 'solicitar dotaciones', texto)).toBe(texto)
    expect(mensajeErrorCaja(new ApiError('x', 409, 'BOVEDA_NO_ACTIVA'), 'solicitar dotaciones', texto)).toMatch(/no está activa/)
    expect(mensajeErrorCaja(new ApiError('x', 403, 'AUTORIZADOR_NO_VALIDO'), 'solicitar dotaciones', texto)).toMatch(/elige otro/)
  })

  it('el supervisor ve solo las pendientes de todas las ventanillas, la más antigua primero', () => {
    const base = { tipoDotacion: 'ADICIONAL', desglose: [], monto: 1, idBoveda: 1, autorizadoPor: 1 }
    const solicitud = (idSolicitud: number, fechaSolicitud: string, estado: string) =>
      ({ ...base, idSolicitud, idJornada: idSolicitud, fechaSolicitud, estado }) as SolicitudDotacion
    const ids = pendientesPorConfirmar([
      [solicitud(1, '2026-12-02T09:00:00-05:00', 'PENDIENTE'), solicitud(2, '2026-12-02T08:00:00-05:00', 'CONFIRMADA')],
      undefined,
      [solicitud(3, '2026-12-02T08:30:00-05:00', 'PENDIENTE')],
    ]).map((item) => item.idSolicitud)
    expect(ids).toEqual([3, 1])
  })

  it('el rechazo exige un motivo y no acepta campos de más', () => {
    expect(rechazarDotacionSchema.safeParse({ motivo: '   ' }).success).toBe(false)
    expect(rechazarDotacionSchema.parse({ motivo: ' Falta firma ' })).toEqual({ motivo: 'Falta firma' })
    expect(rechazarDotacionSchema.safeParse({ motivo: 'PRUEBA', extra: 1 }).success).toBe(false)
  })

  it('al confirmar, los códigos del backend dicen qué hacer', () => {
    const texto = 'No pudimos saber si la operación quedó hecha.'
    expect(mensajeErrorCaja(new ApiError('x', 403, 'AUTORIZADOR_NO_ASIGNADO'), 'confirmar dotaciones', texto)).toMatch(/eligió el cajero/)
    expect(mensajeErrorCaja(new ApiError('x', 409, 'LIMITE_EFECTIVO_CAJA_EXCEDIDO'), 'confirmar dotaciones', texto)).toMatch(/límite de efectivo/)
    expect(mensajeErrorCaja(new ApiError('x', 409, 'SOLICITUD_DOTACION_RESUELTA'), 'confirmar dotaciones', texto)).toMatch(/ya fue resuelta/)
  })

  it('una inicial insuficiente dice el mínimo de apertura que devolvió el backend', () => {
    const insuficiente = (montoRequerido?: string) =>
      new ApiError('La dotación inicial no alcanza el monto mínimo de apertura.', 409, 'DOTACION_INICIAL_INSUFICIENTE', [], undefined, [], montoRequerido)
    const conMinimo = mensajeErrorCaja(insuficiente('5000.00'), 'solicitar dotaciones')
    expect(conMinimo).toMatch(/no alcanza el monto mínimo de apertura/)
    expect(conMinimo).toContain(`El mínimo es ${formatearMonto(5000)}.`)
    // Sin el monto (o con uno ilegible) no se inventa ninguno
    expect(mensajeErrorCaja(insuficiente(), 'solicitar dotaciones')).not.toMatch(/El mínimo es/)
    expect(mensajeErrorDotacionSupervisor(insuficiente('750.50'), 'confirmar dotaciones')).toMatch(/Recházala/)
    expect(mensajeErrorDotacionSupervisor(insuficiente('750.50'), 'confirmar dotaciones')).toContain(`El mínimo es ${formatearMonto(750.5)}.`)
  })

  it('las reglas de la dotación inicial tienen un texto para el cajero y otro para el supervisor', () => {
    const conflicto = (codigo: string) => new ApiError('detalle', 409, codigo)
    expect(mensajeErrorCaja(conflicto('DOTACION_INICIAL_YA_CONFIRMADA'), 'solicitar dotaciones')).toMatch(/dotación adicional/)
    expect(mensajeErrorCaja(conflicto('DOTACION_INICIAL_CUADRE_EXISTENTE'), 'solicitar dotaciones')).toMatch(/otro saldo inicial/)
    expect(mensajeErrorDotacionSupervisor(conflicto('DOTACION_INICIAL_YA_CONFIRMADA'), 'confirmar dotaciones')).toMatch(/Rechaza esta solicitud/)
    expect(mensajeErrorDotacionSupervisor(conflicto('DOTACION_INICIAL_CUADRE_EXISTENTE'), 'confirmar dotaciones')).toMatch(/avisa al cajero/)
    expect(mensajeErrorDotacionSupervisor(conflicto('JORNADA_NO_ABIERTA'), 'confirmar dotaciones')).toMatch(/del cajero/)
    // El resto cae en los mensajes comunes
    expect(mensajeErrorDotacionSupervisor(conflicto('LIMITE_EFECTIVO_CAJA_EXCEDIDO'), 'confirmar dotaciones')).toMatch(/límite de efectivo/)
  })

  it('solo la respuesta definitiva del backend marca una solicitud como de otro supervisor', () => {
    expect(solicitudDeOtroSupervisor(new ApiError('x', 403, 'AUTORIZADOR_NO_ASIGNADO'))).toBe(true)
    expect(solicitudDeOtroSupervisor(new ApiError('x', 403, 'DOBLE_CUSTODIA'))).toBe(true)
    // «Ya no habilitado», sin permiso, otra agencia o sin respuesta no prueban a quién está asignada
    expect(solicitudDeOtroSupervisor(new ApiError('x', 403, 'AUTORIZADOR_NO_VALIDO'))).toBe(false)
    expect(solicitudDeOtroSupervisor(new ApiError('x', 403, 'SIN_PERMISO'))).toBe(false)
    expect(solicitudDeOtroSupervisor(new ApiError('x', 403, 'SIN_ACCESO_AGENCIA'))).toBe(false)
    expect(solicitudDeOtroSupervisor(new ApiError('Network Error', null, 'network'))).toBe(false)
  })

  it('asignadaAMi se lee tal cual llega: true, false o ausente, sin valor por defecto', () => {
    const base = {
      idSolicitud: 41,
      idJornada: 55,
      idBoveda: 4,
      autorizadoPor: 9,
      fechaSolicitud: '2026-12-14T08:40:00-05:00',
      tipoDotacion: 'INICIAL',
      desglose: [{ idDenominacion: 1, cantidad: 50 }],
      monto: 5000,
      estado: 'PENDIENTE',
    }
    expect(solicitudDotacionSchema.parse({ ...base, asignadaAMi: true }).asignadaAMi).toBe(true)
    expect(solicitudDotacionSchema.parse({ ...base, asignadaAMi: false }).asignadaAMi).toBe(false)
    const anterior = solicitudDotacionSchema.parse(base)
    expect(anterior.asignadaAMi).toBeUndefined()
    expect('asignadaAMi' in anterior).toBe(false)
    expect(solicitudDotacionSchema.safeParse({ ...base, asignadaAMi: 'true' }).success).toBe(false)
  })

  it('la bandeja quita las acciones solo con asignadaAMi false o tras el rechazo del backend', () => {
    expect(motivoSinAcciones({ asignadaAMi: true })).toBeNull()
    // Backend anterior: se ofrecen y decide el backend
    expect(motivoSinAcciones({})).toBeNull()
    expect(motivoSinAcciones({ asignadaAMi: false })).toBe('no-asignada')
    // Lo que respondió el backend al intentar resolverla pesa más que el indicador
    expect(motivoSinAcciones({ asignadaAMi: true }, 'otro-supervisor')).toBe('otro-supervisor')
    expect(motivoSinAcciones({}, 'propia')).toBe('propia')
  })

  it('el supervisor que ya no está habilitado lee su propio texto, no el del cajero', () => {
    const noValido = new ApiError('detalle', 403, 'AUTORIZADOR_NO_VALIDO')
    expect(mensajeErrorDotacionSupervisor(noValido, 'confirmar dotaciones')).toMatch(/Ya no estás habilitado/)
  })
})
