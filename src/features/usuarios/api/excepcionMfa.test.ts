import { describe, expect, it } from 'vitest'
import { estadoExcepcionSchema, excepcionSchema } from '@/features/usuarios/api/excepcionMfa'

it('SEG009Consulta exige los dos indicadores de OpenAPI 1.7.0 sin inferir el acceso por las fechas', () => {
  const base = { idSolicitud: 74, desdeUtc: '2026-11-24T10:00:00Z', hastaUtc: '2026-11-24T12:00:00Z',
    controles: 'Revisión diaria de movimientos' }
  for (const dentroDePlazo of [true, false]) {
    expect(estadoExcepcionSchema.safeParse({ ...base, dentroDePlazo }).success).toBe(false)
    for (const revocadaPorCorte of [true, false]) {
      const estado = { ...base, dentroDePlazo, revocadaPorCorte }
      expect(estadoExcepcionSchema.parse(estado)).toEqual(estado)
    }
  }
  expect(estadoExcepcionSchema.safeParse({ ...base, revocadaPorCorte: false }).success).toBe(false)
})

const datos = { horas: 2, motivo: 'Reposición de dispositivo', controles: 'Supervisión del responsable' }

describe('SEG009 · contrato provisional de excepción', () => {
  it.each([1, 24])('admite %i horas', horas => {
    expect(excepcionSchema.parse({ ...datos, horas }).horas).toBe(horas)
  })
  it.each([{ horas: 0 }, { horas: 25 }, { horas: 1.5 }, { horas: '2' }, { motivo: ' '.repeat(10) },
    { motivo: 'a'.repeat(301) }, { controles: 'a'.repeat(19) }, { controles: 'a'.repeat(501) },
    { idEntidad: 1 }, { factor: 'otro' }])('rechaza información fuera de contrato %o', cambio => {
    expect(excepcionSchema.safeParse({ ...datos, ...cambio }).success).toBe(false)
  })
})
