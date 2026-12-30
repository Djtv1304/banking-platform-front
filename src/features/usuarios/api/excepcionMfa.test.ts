import { describe, expect, it } from 'vitest'
import { excepcionSchema } from '@/features/usuarios/api/excepcionMfa'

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
