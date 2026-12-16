import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api'
import { admitePagoJudicial, errorPagoJudicial, mensajeErrorPagoJudicial } from '@/features/cuenta/lib/pago-judicial'

const orden = { tipoRetencion: 'OrdenJudicial', estado: 'Activa', origen: 'Manual' }

describe('admitePagoJudicial', () => {
  it('solo ofrece el pago de una orden judicial activa y manual a quien tiene ret-ejecutar', () => {
    expect(admitePagoJudicial(orden, ['cta-retencion', 'ret-ejecutar'])).toBe(true)
    expect(admitePagoJudicial(orden, ['cta-retencion'])).toBe(false)
    expect(admitePagoJudicial(orden, undefined)).toBe(false)
    expect(admitePagoJudicial({ ...orden, tipoRetencion: 'Administrativa' }, ['ret-ejecutar'])).toBe(false)
    expect(admitePagoJudicial({ ...orden, estado: 'Liberada' }, ['ret-ejecutar'])).toBe(false)
    expect(admitePagoJudicial({ ...orden, origen: 'Modulo' }, ['ret-ejecutar'])).toBe(false)
  })
})

describe('errorPagoJudicial', () => {
  it('pide destino y referencia de hasta 60 caracteres', () => {
    expect(errorPagoJudicial(' ', 'OJ-1')).toMatch(/cuenta de destino/)
    expect(errorPagoJudicial('100', '  ')).toMatch(/referencia/)
    expect(errorPagoJudicial('100', 'x'.repeat(61))).toMatch(/60/)
    expect(errorPagoJudicial('100', 'OJ-1')).toBeNull()
  })
})

describe('mensajeErrorPagoJudicial', () => {
  const mensaje = (status: number | null, code: string, detalle = 'Detalle del backend.') =>
    mensajeErrorPagoJudicial(new ApiError(detalle, status, code))

  it('explica que la función no está habilitada mientras falte configuración', () => {
    for (const code of ['PAGO_JUDICIAL_NO_CONFIGURADO', 'CONFIGURACION_INCOMPLETA', 'OPERACION_NO_CONFIGURADA'])
      expect(mensaje(503, code)).toMatch(/no está habilitado/)
  })

  it('traduce los rechazos de negocio del contrato', () => {
    expect(mensaje(422, 'REFERENCIA_JUDICIAL_INVALIDA')).toMatch(/no coincide/)
    expect(mensaje(422, 'MISMA_CUENTA')).toMatch(/distinta/)
    expect(mensaje(409, 'RETENCION_REQUIERE_REVISION')).toMatch(/revisión/)
    expect(mensaje(409, 'SOLICITUD_YA_PENDIENTE')).toMatch(/Aprobaciones/)
  })

  it('pide revisar Aprobaciones antes de reintentar si no hay confirmación', () => {
    expect(mensaje(null, 'network_error')).toMatch(/Consulta Aprobaciones/)
    expect(mensaje(500, 'unknown')).toMatch(/Consulta Aprobaciones/)
  })

  it('conserva el detalle del backend en los demás rechazos', () => {
    expect(mensaje(422, 'CUENTA_NO_ACTIVA', 'La cuenta destino no está activa.')).toBe('La cuenta destino no está activa.')
    expect(mensaje(403, 'forbidden')).toMatch(/Tu rol/)
  })
})
