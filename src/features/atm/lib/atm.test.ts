import { describe, expect, it } from 'vitest'

import { cuadreSchema, solicitudEfectivoSchema } from '@/features/atm/api/atm.contract'
import { accesoAtm, formatearMonto } from '@/features/atm/lib/acceso'

describe('acceso a ATM', () => {
  it('el cajero de ventanilla no administra terminales ni cuadres', () => {
    expect(accesoAtm(['CAJERO'])).toEqual({ terminales: false, administrarTerminales: false, pedirEfectivo: false, solicitudes: false, cuadres: false, operarCuadre: false })
  })
  it('el auditor consulta cuadres pero no los opera', () => {
    const a = accesoAtm(['auditor'])
    expect(a.cuadres).toBe(true)
    expect(a.operarCuadre).toBe(false)
  })
  it('solo el administrador da de alta ATM y configura gavetas; el supervisor pide efectivo', () => {
    expect(accesoAtm(['SUPERVISOR'])).toMatchObject({ administrarTerminales: false, pedirEfectivo: true })
    expect(accesoAtm(['ADMIN'])).toMatchObject({ administrarTerminales: true, pedirEfectivo: true })
  })
  it('el supervisor opera cuadres y solicitudes', () => {
    expect(accesoAtm(['SUPERVISOR'])).toMatchObject({ terminales: true, solicitudes: true, operarCuadre: true })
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
  })
})
