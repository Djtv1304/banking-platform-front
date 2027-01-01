import { describe, expect, it } from 'vitest'

import { etiquetaObjetivo, idLegible } from '@/features/aprobaciones/lib/presentacion'
import { translate, type Message, type MessageValues } from '@/shared/i18n/catalog'

const en = (idioma: 'es' | 'en') => (mensaje: Message, valores?: MessageValues) => translate(idioma, mensaje, valores)

describe('objetivo legible en la bandeja', () => {
  it('muestra el negocio y no el código interno, en los dos idiomas', () => {
    expect(idLegible('AutorizacionOperacion', '1-Ejecucion_Retencion', en('es'))).toBe('Segmento 1 · Pago judicial')
    expect(idLegible('AutorizacionOperacion', '1-Ejecucion_Retencion', en('en'))).toBe('Segment 1 · Court-ordered payment')
    expect(idLegible('AltaUsuario', 'aGFzaA', en('es'))).toBe('Usuario nuevo')
    expect(idLegible('UsuarioRoles', '7', en('es'))).toBe('7')
  })

  it('distingue las solicitudes de Directorio y de MFA sin mostrar la huella del correo', () => {
    const huella = 'n4bQgYhMfWWaL-qgxVrQFaO_TxsrC4Is0V1sFbDwCgg'
    const persona = { nombre: 'Ana QA', username: 'ana.qa' }
    expect(etiquetaObjetivo('Directorio', en('es'))).toBe('Directorio de usuarios')
    expect(idLegible('Directorio', huella, en('es'))).toBe('Alta de usuario')
    expect(idLegible('Directorio', huella, en('es'), persona)).toBe('Alta de usuario · Ana QA (ana.qa)')
    expect(idLegible('Directorio', '32', en('es'))).toBe('Roles, vigencia o baja del usuario #32')
    expect(idLegible('Directorio', '32', en('en'))).toBe('Roles, access dates, or offboarding for user #32')
    expect(etiquetaObjetivo('Personal', en('es'))).toBe('Excepción temporal de MFA')
    expect(idLegible('Personal', '32', en('en'))).toBe('User #32')
  })
})
