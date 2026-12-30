import { describe, expect, it } from 'vitest'

import { idLegible } from '@/features/aprobaciones/lib/presentacion'
import { translate, type Message, type MessageValues } from '@/shared/i18n/catalog'

const en = (idioma: 'es' | 'en') => (mensaje: Message, valores?: MessageValues) => translate(idioma, mensaje, valores)

describe('objetivo legible en la bandeja', () => {
  it('muestra el negocio y no el código interno, en los dos idiomas', () => {
    expect(idLegible('AutorizacionOperacion', '1-Ejecucion_Retencion', en('es'))).toBe('Segmento 1 · Pago judicial')
    expect(idLegible('AutorizacionOperacion', '1-Ejecucion_Retencion', en('en'))).toBe('Segment 1 · Court-ordered payment')
    expect(idLegible('AltaUsuario', 'aGFzaA', en('es'))).toBe('Usuario nuevo')
    expect(idLegible('UsuarioRoles', '7', en('es'))).toBe('7')
  })
})
