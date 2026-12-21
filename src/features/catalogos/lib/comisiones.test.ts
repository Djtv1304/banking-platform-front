import { describe, expect, it } from 'vitest'

import type { Exoneracion } from '@/features/catalogos/api/comisiones.api'
import {
  alcanceExoneracion, cambiosExoneracion, errorAsociacion, exoneracionAFormulario, leerExoneracion, reglaYaEmpezo,
} from '@/features/catalogos/lib/comisiones'

const HOY = '2026-12-15'
const comision = { vigenciaDesde: '2026-01-01', vigenciaHasta: '2027-12-31' }
const asociacion = { idComision: 4, idCanal: 2, codigoTipoTransaccion: 'Retiro', vigenciaDesde: HOY, vigenciaHasta: null }

const regla: Exoneracion = {
  idExoneracion: 9, idComision: 4, idProducto: 1, idSubProducto: 3, tipoCliente: 'Natural',
  operacionesGratisMes: 2, porcentajeExonerado: 50, vigenciaDesde: '2027-01-01', vigenciaHasta: null, estado: 'A', codigo: 'JOVEN-NAT', prioridad: 10,
}

describe('errorAsociacion', () => {
  it('conserva la gratuidad de la transferencia interna WEB sin afectar ventanilla', () => {
    const envio = { ...asociacion, codigoTipoTransaccion: 'Transferencia_Enviada', vigenciaHasta: '2027-12-31' }
    expect(errorAsociacion({ ...envio, idCanal: 20 }, comision, HOY, 'WEB')).toContain('no tienen comisión')
    expect(errorAsociacion({ ...envio, idCanal: 3 }, comision, HOY, 'VENT')).toBeNull()
  })

  it('pide el tipo de transacción', () => {
    expect(errorAsociacion({ ...asociacion, codigoTipoTransaccion: '' }, comision, HOY, 'VENT')).toBe('Elige el tipo de transacción.')
  })

  it('no acepta un inicio pasado ni un final que no sea posterior', () => {
    expect(errorAsociacion({ ...asociacion, vigenciaDesde: '2026-12-14' }, comision, HOY, 'VENT')).toMatch(/antes de hoy/)
    expect(errorAsociacion({ ...asociacion, vigenciaHasta: HOY }, comision, HOY, 'VENT')).toMatch(/posterior/)
  })

  it('exige quedar dentro de la vigencia de la comisión', () => {
    expect(errorAsociacion(asociacion, comision, HOY, 'VENT')).toMatch(/dentro de la vigencia/)
    expect(errorAsociacion({ ...asociacion, vigenciaHasta: '2028-01-01' }, comision, HOY, 'VENT')).toMatch(/dentro de la vigencia/)
    expect(errorAsociacion({ ...asociacion, vigenciaHasta: '2027-12-31' }, comision, HOY, 'VENT')).toBeNull()
    expect(errorAsociacion(asociacion, { ...comision, vigenciaHasta: null }, HOY, 'VENT')).toBeNull()
  })
})

describe('leerExoneracion', () => {
  const campos = { ...exoneracionAFormulario(), porcentajeExonerado: '25,5', vigenciaDesde: HOY }

  it('arma la regla con alcance general y el porcentaje con dos decimales', () => {
    expect(leerExoneracion(campos, 4, HOY)).toEqual({
      regla: {
        idComision: 4, idProducto: null, idSubProducto: null, tipoCliente: null, operacionesGratisMes: null,
        porcentajeExonerado: '25.50', vigenciaDesde: HOY, vigenciaHasta: null, estado: 'A', codigo: null, prioridad: 100,
      },
    })
  })

  it.each([
    [{ porcentajeExonerado: '100.01' }, /0 a 100/],
    [{ porcentajeExonerado: '' }, /0 a 100/],
    [{ operacionesGratisMes: '32768' }, /32.767/],
    [{ operacionesGratisMes: '1.5' }, /entero/],
    [{ vigenciaDesde: '2026-12-01' }, /antes de hoy/],
    [{ vigenciaDesde: '' }, /desde cuándo/],
    [{ vigenciaHasta: HOY }, /posterior/],
    [{ codigo: 'CON ESPACIO' }, /sin espacios/],
    [{ codigo: 'A'.repeat(21) }, /de 1 a 20/],
    [{ prioridad: '0' }, /de 1 a 32.767/],
    [{ prioridad: '32768' }, /de 1 a 32.767/],
    [{ prioridad: '' }, /de 1 a 32.767/],
  ])('rechaza %o', (cambio, mensaje) => {
    const leida = leerExoneracion({ ...campos, ...cambio }, 4, HOY)
    expect('error' in leida && leida.error).toMatch(mensaje)
  })

  it('envía el código en mayúsculas y la prioridad elegida', () => {
    const leida = leerExoneracion({ ...campos, codigo: 'joven_nat', prioridad: '5' }, 4, HOY)
    expect('regla' in leida && [leida.regla.codigo, leida.regla.prioridad]).toEqual(['JOVEN_NAT', 5])
  })

  it('conserva el estado de la regla que se edita', () => {
    const leida = leerExoneracion(campos, 4, HOY, 'I')
    expect('regla' in leida && leida.regla.estado).toBe('I')
  })
})

describe('cambiosExoneracion', () => {
  it('envía solo lo que cambió', () => {
    const leida = leerExoneracion({ ...exoneracionAFormulario(regla), operacionesGratisMes: '' }, 4, HOY)
    expect('regla' in leida && cambiosExoneracion(regla, leida.regla)).toEqual({ operacionesGratisMes: null })
  })

  it('cambia la prioridad pero nunca reenvía el código', () => {
    const leida = leerExoneracion({ ...exoneracionAFormulario(regla), prioridad: '20', codigo: 'OTRO' }, 4, HOY)
    expect('regla' in leida && cambiosExoneracion(regla, leida.regla)).toEqual({ prioridad: 20 })
  })

  it('no ve cambio en el porcentaje con el mismo valor', () => {
    const leida = leerExoneracion({ ...exoneracionAFormulario(regla), porcentajeExonerado: '50' }, 4, HOY)
    expect('regla' in leida && cambiosExoneracion(regla, leida.regla)).toEqual({})
  })
})

describe('presentación', () => {
  const nombres = { producto: (id: number) => `P${id}`, subproducto: (id: number) => `S${id}` }

  it('describe el alcance más específico', () => {
    expect(alcanceExoneracion(regla, nombres)).toBe('S3 · Persona natural')
    expect(alcanceExoneracion({ idProducto: 1, idSubProducto: null, tipoCliente: 'Juridico' }, nombres)).toBe('P1 · Persona jurídica')
    expect(alcanceExoneracion({ idProducto: null, idSubProducto: null, tipoCliente: null }, nombres)).toBe('Todos los clientes')
  })

  it('una regla que ya empezó solo cambia de estado', () => {
    expect(reglaYaEmpezo({ vigenciaDesde: '2026-12-14' }, HOY)).toBe(true)
    expect(reglaYaEmpezo({ vigenciaDesde: HOY }, HOY)).toBe(false)
  })
})
