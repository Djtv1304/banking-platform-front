import { describe, expect, it } from 'vitest'

import { PERMISOS } from '@/shared/lib/permisos'
import { cuadreSchema, solicitudEfectivoSchema } from '@/features/atm/api/atm.contract'
import { accesoAtm, formatearMonto } from '@/features/atm/lib/acceso'
import { armarAlta, armarEdicion, armarSolicitud } from '@/features/atm/lib/formularios'

describe('acceso a cajeros', () => {
  it('el cajero de ventanilla, sin permisos atm-*, no ve nada', () => {
    expect(accesoAtm([])).toEqual({ consultar: false, operar: false, administrar: false })
  })
  it('el auditor y el contador (atm-consultar) consultan pero no operan', () => {
    expect(accesoAtm([PERMISOS.atmConsultar])).toEqual({ consultar: true, operar: false, administrar: false })
  })
  it('el supervisor (consultar y operar) no administra', () => {
    expect(accesoAtm([PERMISOS.atmConsultar, PERMISOS.atmOperar])).toEqual({ consultar: true, operar: true, administrar: false })
  })
  it('los permisos de otros módulos no abren ATM', () => {
    expect(accesoAtm([PERMISOS.productosConsultar]).consultar).toBe(false)
  })
})

describe('contrato', () => {
  it('acepta un cuadre pendiente sin conteo físico', () => {
    const r = cuadreSchema.safeParse({ idCuadreATM: 1, idATM: 2, saldoInicial: 100, totalDepositos: 0, totalRetiros: 0, saldoFinalTeorico: 100, estadoCuadre: 'PENDIENTE_ARQUEO', idUsuarioResponsable: 3 })
    expect(r.success).toBe(true)
  })
  it('rechaza un estado de cuadre desconocido', () => {
    expect(cuadreSchema.safeParse({ idCuadreATM: 1, idATM: 2, saldoInicial: 1, totalDepositos: 0, totalRetiros: 0, saldoFinalTeorico: 1, estadoCuadre: 'X', idUsuarioResponsable: 3 }).success).toBe(false)
  })
  it('rechaza una solicitud sin tipo válido', () => {
    expect(solicitudEfectivoSchema.safeParse({ idSolicitud: 1, idATM: 1, idBoveda: 1, tipo: 'Otro', estado: 'Pendiente', monto: 1, gavetas: [], solicitadoPor: 1, fechaSolicitud: 'x' }).success).toBe(false)
  })
  it('da formato de moneda y guion si no hay valor', () => {
    expect(formatearMonto(null)).toBe('—')
    expect(formatearMonto(12.5)).toContain('12,50')
    expect(formatearMonto(-20)).toBe('-$20,00')
  })
})

const ALTA = { codigoATM: 'ATM00001', codigoAdquirente: '12345', tipoTerminal: 'ATM' as const, idCanal: '2', fechaInstalacion: '2026-12-01', idAgencia: '', ubicacion: '  ', numeroSerieATM: '' }

describe('formularios de cajeros (E10-02 y E10-03)', () => {
  it('solo con atm-administrar se da de alta y configura', () => {
    expect(accesoAtm([PERMISOS.atmAdministrar]).administrar).toBe(true)
    expect(accesoAtm([PERMISOS.atmConsultar, PERMISOS.atmOperar]).administrar).toBe(false)
  })
  it('omite los campos opcionales vacíos en el alta', () => {
    expect(armarAlta(ALTA)).toEqual({ codigoATM: 'ATM00001', codigoAdquirente: '12345', tipoTerminal: 'ATM', idCanal: 2, fechaInstalacion: '2026-12-01' })
  })
  it('rechaza códigos con formato inválido', () => {
    expect(armarAlta({ ...ALTA, codigoATM: 'ATM1' })).toBeNull()
    expect(armarAlta({ ...ALTA, codigoAdquirente: '123' })).toBeNull()
    expect(armarEdicion({ ubicacion: '', numeroSerieATM: '', codigoAdquirente: '1' })).toBeNull()
  })
  it('la solicitud lleva solo las gavetas con piezas', () => {
    expect(armarSolicitud('7', { 1: '100', 2: '', 3: '0' }, ' ')).toEqual({ idBoveda: 7, gavetas: [{ numeroGaveta: 1, cantidad: 100 }] })
    expect(armarSolicitud('', { 1: '100' }, '')).toBeNull()
    expect(armarSolicitud('7', { 1: '1.5' }, '')).toBeNull()
  })
})
