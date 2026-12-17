import { describe, expect, it } from 'vitest'
import { accionesPermitidas, PERMISOS } from '@/shared/lib/permisos'
import {
  aprobacionSchema, auxiliares, diferencias, leerPlan, leerRecibo, manifiestoSchema,
} from '@/features/contabilidad/api/corte.contract'

const id = 'f6678574-6493-4677-8760-cb8ce37df240'
const datos = {
  IdCorte: 'ae8790c3-9b5e-4e38-b649-7f722d848321', FechaCorte: '2026-12-15T17:00:00',
  NumeroAsiento: 'E201-QA', IdFechaContable: 18, IdAgencia: '001',
  Controles: auxiliares.map((CodigoAuxiliar, i) => ({
    CodigoAuxiliar, IdCustodio: 'QA', Fuente: 'Mayor', Evidencia: 'Acta', Monto: [1, 0, 0, 0.1, 0.2][i],
  })),
  ConciliacionAhorro: { Libro210135: 0.3, LibroPN: 0.1, LibroPJ: 0.2, OperativoPN: 0.1, OperativoPJ: 0.2,
    LineasSinMapeo: 0, EsEnsayo: false, Evidencia: 'Conciliación' },
}
const respuesta = {
  IdPlan: id, HashPlan: 'FA'.repeat(32), IdSolicitud: null,
  Contenido: JSON.stringify({ ...datos, IdPlan: id, Alcance: 'EFECTIVO_AHORRO', PreparadoPor: 96 }),
}

describe('E2-01 · permisos de la sesión', () => {
  it('no otorga acceso por rol ni por una función contable distinta', () => {
    expect(accionesPermitidas(['ADMIN', 'CONTADOR'], [], ['contabilidad.cuentas.editar'])).not.toContain(PERMISOS.corteAcceder)
  })
  it.each([
    ['con-reclasificacion-preparar', PERMISOS.cortePreparar, PERMISOS.corteAprobar],
    ['con-reclasificacion-aprobar', PERMISOS.corteAprobar, PERMISOS.cortePreparar],
  ])('distingue %s', (permiso, permitido, prohibido) => {
    const acciones = accionesPermitidas(['CONTADOR'], [permiso], [])
    expect(acciones).toEqual(expect.arrayContaining([PERMISOS.corteAcceder, permitido]))
    expect(acciones).not.toContain(prohibido)
  })
})

describe('E2-01 · manifiesto institucional', () => {
  it('concilia en centavos, con controles de importe cero y varios custodios', () => {
    const plan = manifiestoSchema.parse(datos)
    plan.Controles.push({ ...plan.Controles[0], IdCustodio: 'Otro' })
    expect(diferencias(plan)).toEqual([])
  })
  it('rechaza identificadores de actor, datos incompletos e importes con fracciones de centavo', () => {
    for (const cambio of [{ PreparadoPor: 1 }, { IdPlan: id }, { Controles: [] }, { IdAgencia: '1' },
      { FechaCorte: '2026-02-30T12:00' }, { Controles: [{ ...datos.Controles[0], Monto: 1.001 }] }]) {
      expect(manifiestoSchema.safeParse({ ...datos, ...cambio }).success).toBe(false)
    }
  })
  it('exige los cinco auxiliares y no admite custodios duplicados en el mismo auxiliar', () => {
    expect(diferencias({ ...datos, Controles: datos.Controles.slice(1) }).join()).toContain('11010505')
    expect(diferencias({ ...datos, Controles: [...datos.Controles, datos.Controles[0]] }).join()).toContain('duplicado')
  })
  it.each([{ Libro210135: 0.31 }, { OperativoPN: 0.11 }, { OperativoPJ: 0 }, { EsEnsayo: true }, { LineasSinMapeo: 1 }])('bloquea diferencias %j', cambio => {
    expect(diferencias({ ...datos, ConciliacionAhorro: { ...datos.ConciliacionAhorro, ...cambio } })).not.toEqual([])
  })
})

describe('E2-01 · aprobación y evidencia', () => {
  it('valida el comentario y el hash sin aceptar un aprobador enviado por el navegador', () => {
    const firma = { hashPlan: respuesta.HashPlan, comentario: 'Revisado' }
    expect(aprobacionSchema.parse(firma)).toEqual(firma)
    for (const cambio of [{ comentario: ' ' }, { comentario: 'a'.repeat(501) }, { hashPlan: 'x'.repeat(64) }, { AprobadoPor: 10 }]) {
      expect(aprobacionSchema.safeParse({ ...firma, ...cambio }).success).toBe(false)
    }
  })
  it('rechaza un plan ajeno al ID consultado y contenido ilegible', () => {
    expect(() => leerPlan(respuesta, datos.IdCorte)).toThrow()
    expect(() => leerPlan({ ...respuesta, Contenido: 'incompleto' })).toThrow()
  })
  it('conserva el signo y vincula el recibo al contenido y hash revisados', () => {
    const revisado = leerPlan(respuesta, id)
    const recibo = { ...respuesta, IdSolicitud: -42 }
    expect(leerRecibo(recibo, revisado).IdSolicitud).toBe(-42)
    for (const cambio of [{ IdSolicitud: null }, { IdSolicitud: 42 }, { IdSolicitud: 0 }, { HashPlan: 'b'.repeat(64) },
      { Contenido: respuesta.Contenido + ' ' }, { IdPlan: datos.IdCorte }]) {
      expect(() => leerRecibo({ ...recibo, ...cambio }, revisado)).toThrow()
    }
  })
})
