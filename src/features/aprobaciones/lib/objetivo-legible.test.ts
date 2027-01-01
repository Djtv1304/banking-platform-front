import { describe, expect, it } from 'vitest'

import { etiquetaObjetivo, etiquetaOperacion, idLegible } from '@/features/aprobaciones/lib/presentacion'
import { translate, type Message, type MessageValues } from '@/shared/i18n/catalog'

const en = (idioma: 'es' | 'en') => (mensaje: Message, valores?: MessageValues) => translate(idioma, mensaje, valores)

describe('objetivo legible en la bandeja', () => {
  it('muestra el negocio y no el código interno, en los dos idiomas', () => {
    expect(idLegible('AutorizacionOperacion', '1-Ejecucion_Retencion', en('es'))).toBe('Segmento 1 · Pago judicial')
    expect(idLegible('AutorizacionOperacion', '1-Ejecucion_Retencion', en('en'))).toBe('Segment 1 · Court-ordered payment')
    expect(idLegible('AltaUsuario', 'aGFzaA', en('es'))).toBe('Usuario nuevo')
    expect(idLegible('UsuarioRoles', '7', en('es'))).toBe('7')
  })

  it('la absorción y las operaciones del historial no muestran códigos internos', () => {
    expect(idLegible('Absorcion', '1', en('es'))).toBe('registro n.º 1')
    expect(etiquetaOperacion('PAR-ABSORCION', en('es'))).toBe('Absorber otra entidad')
    expect(etiquetaOperacion('PAR-ABSORCION', en('en'))).toBe('Take over another entity')
    expect(etiquetaOperacion('NUEVA-SIN-NOMBRE', en('es'))).toBe('NUEVA-SIN-NOMBRE')
    // Herramienta retirada: las solicitudes históricas siguen legibles
    expect(etiquetaOperacion('CON-CORTE-E201', en('es'))).toBe('Corte contable')
    expect(etiquetaObjetivo('E201.PlanCorte', en('es'))).toBe('Corte contable')
  })
})
