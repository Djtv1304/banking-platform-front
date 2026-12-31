import { expect, it } from 'vitest'
import { perfilesMfa, proponerPerfiles } from '@/features/parametros/api/perfilesMfa'
import { ROLES_USUARIO } from '@/features/usuarios/api/usuarios.contract'

const politica = {
  niveles: Object.fromEntries(ROLES_USUARIO.map(r => [r, 1])),
  privilegiados: ['AUDITOR'], incompatibles: [['ASESOR', 'CAJERO']],
}
const base = { activa: true, recuperar_correo: false, permiso: 'usuarios:editar', politica }
const actual = JSON.stringify(base)

it('mantiene passkey por defecto y conserva los campos institucionales', () => {
  expect(perfilesMfa(actual)?.seleccion).toEqual([])
  const valor = proponerPerfiles(actual, ['CAJERO'])
  expect(JSON.parse(valor!)).toEqual({ ...base, politica: { ...politica, excepcion_authkit: ['CAJERO'] } })
  expect(perfilesMfa(proponerPerfiles(valor!, []))?.seleccion).toEqual([])
  expect(proponerPerfiles(valor!, ['CAJERO'])).toBeUndefined()
})

it('prepara la política histórica sin activarla ni duplicar una lista vacía', () => {
  const historica = {
    activa: false, recuperar_correo: false, permiso: 'usuarios:editar',
    politica: {
      niveles: { ADMIN: 5, ASESOR: 1, CAJERO: 1, SUPERVISOR: 2, APROBADOR_CREDITO: 2, CONTADOR: 3, AUDITOR: 3 },
      privilegiados: ['AUDITOR'], incompatibles: [['CAJERO', 'AUDITOR']],
    },
  }
  const original = JSON.stringify(historica)
  expect(perfilesMfa(original)?.config).toEqual(historica)
  const propuesta = proponerPerfiles(original, [])!
  expect(JSON.parse(propuesta)).toEqual({ ...historica, politica: { ...historica.politica, excepcion_authkit: [] } })
  expect(proponerPerfiles(propuesta, [])).toBeUndefined()
  expect(perfilesMfa(proponerPerfiles(propuesta, ['CAJERO']))?.config.activa).toBe(false)
})

it('descarta políticas ambiguas, perfiles privilegiados y propuestas duplicadas', () => {
  for (const dato of ['{', 'x'.repeat(501), JSON.stringify({ ...base, activa: 'false' }),
    JSON.stringify({ ...base, politica: null }), JSON.stringify({ ...base, extra: true })]) {
    expect(perfilesMfa(dato)).toBeUndefined()
  }
  const repetidos = { ...politica, incompatibles: [...politica.incompatibles, ['CAJERO', 'ASESOR']] }
  expect(perfilesMfa(JSON.stringify({ ...base, politica: repetidos }))).toBeUndefined()
  expect(proponerPerfiles(actual, ['ADMIN'])).toBeUndefined()
  expect(proponerPerfiles(actual, ['AUDITOR'])).toBeUndefined()
  expect(proponerPerfiles(actual, ['ASESOR', 'ASESOR'])).toBeUndefined()
})
