import { mensajeErrorFeriados } from '@/features/contabilidad/lib/feriados'
import { mensajeErrorTiposConceptos } from '@/features/contabilidad/lib/tipos-conceptos'
import { ApiError } from '@/shared/api'
import { isMessage, translate } from '@/shared/i18n/catalog'
import { mensajeErrorAsientoManual } from '@/features/contabilidad/lib/asiento-manual'
import { presentarResultadoCuenta } from '@/features/contabilidad/lib/mensajes'
import { mensajeValidacionCuenta } from '@/features/contabilidad/lib/cuenta-form'
import { describe, expect, it } from 'vitest'
import { etiquetaCodigoContable, etiquetaContable, presentacionSolicitudPlantilla } from '@/features/contabilidad/lib/etiquetas'

describe('localización contable', () => {
  it('conserva nombres proporcionados, incluso si parecen códigos o contienen espacios', () => {
    expect(etiquetaContable('DEBITO', '  AJUSTE_ESPECIAL  ')).toBe('  AJUSTE_ESPECIAL  ')
    expect(etiquetaContable('DEBITO', 'DEBITO')).toBe('DEBITO')
    expect(presentacionSolicitudPlantilla.valor('CodigoPlantilla', 'CAJA_DEPOSITO', { Nombre: 'AJUSTE_ESPECIAL' }, 'en')).toBe('AJUSTE_ESPECIAL')
  })
  it('localiza códigos cerrados y conserva códigos desconocidos', () => {
    expect(etiquetaCodigoContable('CREDITO', 'en')).toBe('Credit')
    expect(etiquetaCodigoContable('DEUDORA', 'en')).toBe('Debit')
    expect(etiquetaCodigoContable('CUSTOM_CODE', 'en')).toBe('CUSTOM_CODE')
    expect(presentacionSolicitudPlantilla.valor('nombre', 'Caja personalizada', {}, 'en')).toBeUndefined()
  })
})

it('localiza validaciones propias sin traducir respuestas del servidor', () => {
  expect(mensajeValidacionCuenta({ type: 'too_small', message: 'Escribe el nombre de la cuenta.' }, 'en')).toBe('Enter the account name.')
  expect(mensajeValidacionCuenta({ type: 'server', message: 'Escribe el nombre de la cuenta.' }, 'en')).toBe('Escribe el nombre de la cuenta.')
  expect(mensajeValidacionCuenta({ type: 'custom', message: 'Ya existe la cuenta 11010101.' }, 'en')).toBe('Account 11010101 already exists.')
})


it('localiza errores propios por código y conserva un mensaje externo que coincide con una clave', () => {
  const traducir = (mensaje: string) => isMessage(mensaje) ? translate('en', mensaje) : mensaje
  const mensaje = 'El asiento ya no existe.'
  expect(mensajeErrorAsientoManual(new ApiError(mensaje, 409, 'ASIENTO_NO_ENCONTRADO'), 'enviar', traducir)).toBe('The entry no longer exists.')
  expect(mensajeErrorAsientoManual(new ApiError(mensaje, 500, 'EXTERNO'), 'enviar', traducir)).toBe(mensaje)
})

it('el resultado de la creación conserva el código y reacciona al idioma', () => {
  const resultado = { pendiente: false, accion: 'crear' as const, codigo: '000123' }
  expect(presentarResultadoCuenta(resultado, 'es')).toBe('Creamos la subcuenta 000123.')
  expect(presentarResultadoCuenta(resultado, 'en')).toBe('Subaccount 000123 was created.')
  expect(presentarResultadoCuenta(resultado, 'es')).toBe('Creamos la subcuenta 000123.')
})


it('los errores propios de feriados y conceptos se localizan y los mensajes API homónimos se conservan', () => {
  const traducir = (mensaje: string) => isMessage(mensaje) ? translate('en', mensaje) : mensaje
  const feriado = 'El feriado ya no existe. Recarga la lista.'
  expect(mensajeErrorFeriados(new ApiError(feriado, 409, 'FERIADO_NO_ENCONTRADO'), 'mantenimiento', traducir)).toBe('The holiday no longer exists. Reload the list.')
  expect(mensajeErrorFeriados(new ApiError(feriado, 500, 'EXTERNO'), 'mantenimiento', traducir)).toBe(feriado)
  const concepto = 'El concepto ya no existe.'
  expect(mensajeErrorTiposConceptos(new ApiError(concepto, 409, 'CONCEPTO_NO_ENCONTRADO'), traducir)).toBe('The concept no longer exists.')
  expect(mensajeErrorTiposConceptos(new ApiError(concepto, 500, 'EXTERNO'), traducir)).toBe(concepto)
})
