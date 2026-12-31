import { describe, expect, it } from 'vitest'

import type { Miembro, Organo } from '@/features/organizacion/api/gobierno.contract'
import { cargosDe, cuerpoMiembro, cuerpoOrgano, diaAnterior, dignidadesDe, esquemaCese, esquemaDignidad, esquemaMiembro, esquemaOrgano, esquemaRegistro, mensajeDesignacion, mensajeGobierno, puedeAnotarRegistro } from '@/features/organizacion/lib/gobierno'
import { ApiError } from '@/shared/api'

const organo = (tipo: Organo['tipo'], modalidadAsamblea: Organo['modalidadAsamblea'] = null): Organo =>
  ({ idOrgano: 1, tipo, nombre: tipo, atribuciones: 'x', modalidadAsamblea, principalesEstatuto: 5, aniosPeriodo: 4, estado: 'A', version: 1 })
const vocal: Miembro = {
  idMiembro: 7, idDignidad: null, idOrgano: 1, idCliente: 11, nombre: 'Ana Prueba', cargo: 'Vocal', calidad: 'Principal', idPrincipal: null, fechaEleccion: '2026-01-10',
  fechaRegistro: '2026-02-01', vigenteDesde: '2026-02-01', fechaFin: '2030-02-01', fechaCese: null, causaCese: null, estado: 'Vigente', dignidad: null, completaPeriodo: false, version: 1,
}
const ALTA = {
  idOrgano: '1', cargo: 'Vocal' as const, idCliente: '11', calidad: 'Principal' as const, idPrincipal: '', fechaEleccion: '2026-01-10', fechaRegistro: '', referenciaActa: '',
  referenciaResolucion: '', completaPeriodo: false, idMiembroOrigen: '', esHistorico: false, dignidad: '' as const, fechaFin: '', fechaCese: '',
}
const errores = (cambio: Partial<Record<keyof typeof ALTA, unknown>>) => esquemaMiembro.safeParse({ ...ALTA, ...cambio }).error?.issues.map((i) => i.path[0]) ?? []

describe('reglas de los formularios de gobierno', () => {
  it('cada órgano ofrece sus cargos y sus puestos', () => {
    expect(cargosDe(organo('ConsejoAdministracion'))).toEqual(['Vocal', 'Secretario'])
    expect(cargosDe(organo('ConsejoVigilancia'))).toEqual(['Vocal'])
    expect(cargosDe(organo('AsambleaGeneral', 'Representantes'))).toEqual(['Representante'])
    expect(cargosDe(organo('AsambleaGeneral', 'Socios'))).toEqual([])
    expect(dignidadesDe(vocal, organo('ConsejoVigilancia'))).toEqual(['Presidente', 'Secretario'])
    expect(dignidadesDe({ ...vocal, calidad: 'Suplente' }, organo('ConsejoAdministracion'))).toEqual(['Secretario'])
    expect(dignidadesDe({ ...vocal, calidad: 'Suplente' }, organo('ConsejoVigilancia'))).toEqual([])
    // Quien asume tras un cese ocupa el cargo antes de su registro ante la SEPS
    expect(dignidadesDe({ ...vocal, fechaRegistro: null }, organo('ConsejoVigilancia'))).toEqual(['Presidente', 'Secretario'])
    for (const cambio of [{ fechaRegistro: null, vigenteDesde: null }, { fechaCese: '2026-05-01' }, { cargo: 'Gerente' as const }, { idMiembro: null }]) {
      expect(dignidadesDe({ ...vocal, ...cambio }, organo('ConsejoAdministracion'))).toEqual([])
    }
  })

  it('el registro se anota solo cuando falta', () => {
    expect(puedeAnotarRegistro(vocal)).toBe(false)
    expect(puedeAnotarRegistro({ ...vocal, fechaRegistro: null })).toBe(true)
    // El secretario que no es vocal no se registra
    expect(puedeAnotarRegistro({ ...vocal, idMiembro: null, idDignidad: 3, fechaRegistro: null })).toBe(false)
  })

  it.each([
    [{}, []],
    [{ idCliente: '' }, ['idCliente']],
    [{ fechaEleccion: '' }, ['fechaEleccion']],
    [{ cargo: 'Gerente', fechaEleccion: '' }, []],
    [{ calidad: 'Suplente' }, ['idPrincipal']],
    [{ fechaRegistro: '2026-01-09' }, ['fechaRegistro']],
    [{ completaPeriodo: true }, ['idMiembroOrigen']],
    [{ esHistorico: true, fechaEleccion: '' }, ['fechaRegistro', 'fechaFin']],
    [{ esHistorico: true, fechaRegistro: '2020-01-01', fechaEleccion: '', fechaFin: '2020-01-01' }, ['fechaFin']],
    [{ esHistorico: true, fechaRegistro: '2020-01-01', fechaEleccion: '', fechaFin: '2024-01-01', completaPeriodo: true, calidad: 'Suplente' }, []],
    [{ esHistorico: true, fechaRegistro: '2020-01-01', fechaEleccion: '', fechaFin: '2024-01-01', dignidad: 'Presidente' }, ['referenciaResolucion']],
    [{ esHistorico: true, fechaRegistro: '2020-01-01', fechaEleccion: '', fechaFin: '2024-01-01', dignidad: 'Presidente', referenciaResolucion: 'RES-1' }, []],
    [{ dignidad: 'Presidente' }, []],
    [{ cargo: 'Secretario' }, ['referenciaResolucion']],
  ])('alta %j señala %j', (cambio, campos) => {
    expect(errores(cambio)).toEqual(campos)
  })

  it('lo que el formulario oculta no viaja', () => {
    const sucio = { ...ALTA, idPrincipal: '5', idMiembroOrigen: '6', fechaFin: '2024-01-01', fechaCese: '2023-01-01', referenciaResolucion: 'RES-1' }
    expect(cuerpoMiembro(sucio)).toEqual({
      idOrgano: 1, idCliente: 11, cargo: 'Vocal', calidad: 'Principal', idPrincipal: null, fechaEleccion: '2026-01-10', fechaRegistro: null,
      idMiembroOrigen: 6, completaPeriodo: false, referenciaActa: null, esHistorico: false,
    })
    expect(cuerpoMiembro({ ...sucio, esHistorico: true, fechaRegistro: '2020-01-01' })).toMatchObject({ idMiembroOrigen: null, fechaFin: '2024-01-01', fechaCese: '2023-01-01' })
    expect(cuerpoMiembro({ ...sucio, cargo: 'Secretario' })).toMatchObject({ calidad: null, idMiembroOrigen: null, esHistorico: false, referenciaResolucion: 'RES-1' })
    expect(cuerpoMiembro({ ...sucio, cargo: 'Gerente', calidad: 'Suplente' })).toMatchObject({ calidad: 'Principal', idPrincipal: null })
  })

  it('el puesto viaja con su resolución solo en un período anterior de vocal principal', () => {
    const historico = { ...ALTA, esHistorico: true, fechaRegistro: '2020-01-01', fechaFin: '2024-01-01', dignidad: 'Presidente' as const, referenciaResolucion: 'RES-1' }
    expect(cuerpoMiembro(historico)).toMatchObject({ dignidad: 'Presidente', referenciaResolucion: 'RES-1' })
    for (const cambio of [{ esHistorico: false }, { calidad: 'Suplente' as const }, { cargo: 'Representante' as const }, { dignidad: '' as const }]) {
      const cuerpo = cuerpoMiembro({ ...historico, ...cambio })
      expect(cuerpo).not.toHaveProperty('dignidad')
      expect(cuerpo).not.toHaveProperty('referenciaResolucion')
    }
  })

  it('órgano, registro, cese y designación validan sus límites', () => {
    const base = { tipo: 'Gerencia' as const, nombre: 'Gerencia', atribuciones: 'Dirigir', modalidadAsamblea: 'Representantes' as const, principalesEstatuto: '1', aniosPeriodo: '4' }
    expect(cuerpoOrgano(esquemaOrgano.parse(base))).toMatchObject({ modalidadAsamblea: null, principalesEstatuto: 1, aniosPeriodo: 4 })
    for (const cambio of [{ aniosPeriodo: '5' }, { principalesEstatuto: '0' }, { tipo: 'AsambleaGeneral', modalidadAsamblea: '' }]) expect(esquemaOrgano.safeParse({ ...base, ...cambio }).success).toBe(false)
    expect(esquemaRegistro({ vigenteDesde: null, fechaEleccion: '2026-01-10' }).safeParse({ fechaRegistro: '2026-01-09' }).success).toBe(false)
    const asumio = esquemaRegistro({ vigenteDesde: '2026-05-02', fechaEleccion: null })
    expect(asumio.safeParse({ fechaRegistro: '2026-05-01' }).error?.issues[0].message).toBe('El registro es anterior al día en que asumió.')
    expect(asumio.safeParse({ fechaRegistro: '2026-05-02' }).success).toBe(true)
    expect(esquemaCese('2026-02-01').safeParse({ fechaCese: '2026-01-31', causa: 'Renuncia', detalle: '' }).success).toBe(false)
    const puesto = { dignidad: 'Presidente', desde: '2026-03-01', referenciaResolucion: 'RES-1', fechaCapacitacion: '' }
    expect(esquemaDignidad.safeParse(puesto).success).toBe(false)
    expect(esquemaDignidad.safeParse({ ...puesto, dignidad: 'Secretario' }).success).toBe(true)
    expect(diaAnterior('2026-03-01')).toBe('2026-02-28')
  })

  it('un código con varios motivos conserva el del servidor', () => {
    const rechazo = (codigo: string, mensaje: string) => new ApiError(mensaje, 409, codigo)
    expect(mensajeGobierno(rechazo('REQUISITO_DIGNIDAD', 'Requiere una capacitación anterior a la posesión.'))).toBe('Requiere una capacitación anterior a la posesión.')
    expect(mensajeGobierno(rechazo('REQUISITO_DIGNIDAD', 'Un motivo nuevo'))).toBeUndefined()
    for (const motivo of [
      'Su principal ya cesó: registre el cese de esta suplencia y dé de alta a la persona como principal que completa el período.',
      'Un secretario que no es vocal solo lleva su fecha de designación y su resolución.',
    ]) expect(mensajeGobierno(rechazo('DATOS_INCOHERENTES', motivo))).toBe(motivo)
    const cruce = 'La persona ya tenía otro puesto del órgano en esas fechas.'
    expect(mensajeGobierno(rechazo('FECHAS_INCOHERENTES', cruce))).toBe(cruce)
    expect(mensajeDesignacion(rechazo('REELECCION_NO_PERMITIDA', ''))).not.toBe(mensajeGobierno(rechazo('REELECCION_NO_PERMITIDA', '')))
  })
})
