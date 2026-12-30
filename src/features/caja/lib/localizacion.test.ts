import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
import { ApiError } from '@/shared/api'
import { mensajeErrorAporte, mensajeErrorCaja, mensajeErrorDeposito, mensajeErrorReverso } from '@/features/caja/api/caja.api'
import { impedimentoAporte } from '@/features/caja/lib/certificados'
import { textoDiferencia } from '@/features/caja/lib/cuadre'
import { etiquetaTipoDotacion, formatearFechaHora, formatearMonto, nombreVentanilla } from '@/features/caja/lib/formato'
import { localizarErroresPiezas, localizarValidacionCaja } from '@/features/caja/lib/localizacion'

describe('localización de ventanilla', () => {
  it('formatea USD y la fecha de Ecuador sin cambiar valores ni nombres propios', () => {
    expect(formatearMonto(1234.5, 'es')).toBe('$1.234,50')
    expect(formatearMonto(1234.5, 'en')).toBe('$1,234.50')
    expect(formatearFechaHora('2026-12-14T13:15:00Z', 'en')).toContain('08:15')
    expect(formatearFechaHora('fecha propia', 'en')).toBe('fecha propia')
    expect(nombreVentanilla({ idCajaFisica: 9, codigoCaja: 'VENT-PROPIA' }, 'en')).toBe('VENT-PROPIA')
    expect(nombreVentanilla({ idCajaFisica: 9, codigoCaja: null }, 'en')).toBe('Teller station 9')
    expect(etiquetaTipoDotacion('INICIAL', 'en')).toBe('Initial')
    expect(etiquetaTipoDotacion('tipo propio ñ', 'en')).toBe('tipo propio ñ')
    expect(textoDiferencia(-1234.5, 'en')).toBe('Shortage of $1,234.50')
  })

  it('traduce códigos conocidos y conserva detalles externos aunque coincidan con un mensaje propio', () => {
    expect(mensajeErrorCaja(new ApiError('detalle del servicio', 409, 'CAJA_EN_USO'), 'abrir', false, 'en')).toContain('already has an open shift')
    expect(mensajeErrorDeposito(new ApiError('detalle del servicio', 422, 'DECLARACION_ORIGEN_FONDOS_REQUERIDA'), 'depositar', false, undefined, 'en')).toContain('source of funds')
    expect(mensajeErrorAporte(new ApiError('detalle del servicio', 404, 'FUNCION_NO_DISPONIBLE'), 'aportar', false, undefined, 'en')).toBe('Teller contributions are not currently enabled.')
    const externo = 'Elige la bóveda que entrega el efectivo.'
    expect(mensajeErrorCaja(new ApiError(externo, 409, 'CODIGO_AJENO'), 'operar', false, 'en')).toBe(externo)
    expect(mensajeErrorReverso(new ApiError(externo, 409, 'REVERSO_NO_SOPORTADO'), 'en')).toBe(externo)
  })

  it('presenta la validación existente en ambos idiomas y deja la clave de denominación intacta', () => {
    const mensaje = 'Ingresa un monto mayor que cero.'
    expect(localizarValidacionCaja(mensaje, 'es')).toBe(mensaje)
    expect(localizarValidacionCaja(mensaje, 'en')).toBe('Enter an amount greater than zero.')
    expect(localizarValidacionCaja(undefined, 'en')).toBeUndefined()
    expect(localizarErroresPiezas({ d2: 'Solo números enteros.' }, 'en')).toEqual({ d2: 'Whole numbers only.' })
  })

  it('localiza el aviso de certificado disponible sin alterar las condiciones de aporte', () => {
    const certificado = { estado: 'PendienteDeposito', minimoPrimerAporte: 100, montoAdicionalPermitido: 50, redencionPorPagar: null }
    expect(impedimentoAporte(certificado, 'en')).toBe('The first contribution requires $100.00, and the client can only contribute $50.00.')
    expect(impedimentoAporte({ ...certificado, montoAdicionalPermitido: 150 }, 'en')).toBeNull()
  })
})
