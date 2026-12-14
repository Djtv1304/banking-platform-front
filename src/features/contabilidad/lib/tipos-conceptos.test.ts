import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import type { TipoAsiento } from '@/features/contabilidad/api/tipos-conceptos.contract'
import {
  conceptoNuevoFormSchema,
  erroresDeFormulario,
  etiquetaModulo,
  filtrarPorTexto,
  mensajeErrorTiposConceptos,
  motivoNoDesactivable,
  soloCambios,
  tipoAsientoFormSchema,
} from '@/features/contabilidad/lib/tipos-conceptos'

const tipo = (cambios: Partial<TipoAsiento> = {}): TipoAsiento => ({
  idTipoAsiento: 1, codigo: 'CAJA_DEPOSITO', nombre: 'Depósito', descripcion: 'Depósito en efectivo', esManual: false,
  modulo: 'Caja', requiereAprobacion: false, tienePlantillaVigente: true, estado: 'Activo', ...cambios,
})

describe('motivoNoDesactivable', () => {
  it('bloquea el automático con plantilla vigente y los tipos que usa el sistema', () => {
    expect(motivoNoDesactivable(tipo())).toBe('Con plantilla vigente')
    expect(motivoNoDesactivable(tipo({ codigo: 'ASIENTO_MANUAL', esManual: true }))).toBe('Lo usa el sistema')
    expect(motivoNoDesactivable(tipo({ codigo: 'MANUAL_RECLASIFICACION', esManual: true }))).toBe('Lo usa el sistema')
  })
  it('deja desactivar el automático sin plantilla y el manual, y siempre deja activar', () => {
    expect(motivoNoDesactivable(tipo({ tienePlantillaVigente: false }))).toBeNull()
    expect(motivoNoDesactivable(tipo({ esManual: true }))).toBeNull()
    expect(motivoNoDesactivable(tipo({ estado: 'Inactivo' }))).toBeNull()
  })
})

describe('formularios', () => {
  it('el código del concepto se recorta, pasa a mayúsculas y sigue el formato del backend', () => {
    expect(conceptoNuevoFormSchema.parse({ codigo: ' pago_1 ', detalle: ' Pago ' })).toEqual({ codigo: 'PAGO_1', detalle: 'Pago' })
    for (const codigo of ['', '1PAGO', '_PAGO', 'PAGO-1', 'PAGÓ', 'A'.repeat(31)]) {
      expect(conceptoNuevoFormSchema.safeParse({ codigo, detalle: 'x' }).success).toBe(false)
    }
  })
  it('respeta los largos máximos del nombre y la descripción', () => {
    expect(tipoAsientoFormSchema.safeParse({ nombre: 'a'.repeat(80), descripcion: 'a'.repeat(250) }).success).toBe(true)
    expect(tipoAsientoFormSchema.safeParse({ nombre: 'a'.repeat(81), descripcion: 'a' }).success).toBe(false)
    expect(tipoAsientoFormSchema.safeParse({ nombre: '  ', descripcion: 'a' }).success).toBe(false)
  })
  it('envía solo lo que cambia, y nada si todo sigue igual', () => {
    expect(soloCambios<{ nombre: string; descripcion: string }>(tipo(), { nombre: 'Otro', descripcion: 'Depósito en efectivo' })).toEqual({ nombre: 'Otro' })
    expect(soloCambios<{ nombre: string }>(tipo(), { nombre: 'Depósito' })).toBeNull()
  })
})

describe('búsqueda y etiquetas', () => {
  it('busca sin distinguir tildes ni mayúsculas', () => {
    const filas = [tipo(), tipo({ nombre: 'Retiro' })]
    expect(filtrarPorTexto(filas, 'DEPOSITO', (t) => [t.nombre])).toEqual([filas[0]])
    expect(filtrarPorTexto(filas, '  ', (t) => [t.nombre])).toBe(filas)
  })
  it('nombra el módulo', () => {
    expect([etiquetaModulo('Creditos'), etiquetaModulo('Caja'), etiquetaModulo(null)]).toEqual(['Créditos', 'Caja', 'Sin asignar'])
  })
})

describe('errores', () => {
  it('traduce los códigos de negocio y conserva el mensaje de los demás', () => {
    expect(mensajeErrorTiposConceptos(new ApiError('x', 409, 'TIPO_ASIENTO_CON_PLANTILLA_VIGENTE'))).toContain('plantilla vigente')
    expect(mensajeErrorTiposConceptos(new ApiError('x', 403, 'ROL_INSUFICIENTE'))).toContain('Tu rol')
    expect(mensajeErrorTiposConceptos(new ApiError('Falló algo', 500, 'OTRO'))).toBe('Falló algo')
  })
  it('lleva al campo los errores de validación y el código repetido', () => {
    const validacion = new ApiError('x', 400, 'DATOS_INVALIDOS', [{ field: 'body.detalle', message: 'Muy largo' }, { field: 'otro', message: 'No' }])
    expect([...erroresDeFormulario(validacion, ['codigo', 'detalle'])]).toEqual([['detalle', 'Muy largo']])
    const repetido = new ApiError('x', 409, 'CONCEPTO_DUPLICADO')
    expect([...erroresDeFormulario(repetido, ['codigo', 'detalle'])]).toEqual([['codigo', 'Ya existe un concepto con ese código.']])
    expect(erroresDeFormulario(repetido, ['detalle']).size).toBe(0)
  })
})
