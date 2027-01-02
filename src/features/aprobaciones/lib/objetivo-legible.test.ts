import { describe, expect, it } from 'vitest'

import { datosExportacion, etiquetaObjetivo, etiquetaOperacion, idLegible, objetivoExportacion, objetivoLegible } from '@/features/aprobaciones/lib/presentacion'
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

  it('nombra una exportación sin su huella y añade el tipo cuando el detalle lo trae', () => {
    const s = { tipoObjetivo: 'Exportacion', idObjetivo: 'a1b2c3'.repeat(10) }
    expect(objetivoLegible(s, en('es'))).toBe('Exportación de datos')
    expect(objetivoLegible(s, en('en'), ' ')).toBe('Data export')
    expect(objetivoLegible({ tipoObjetivo: 'Personal', idObjetivo: '32' }, en('es'))).toBe('Excepción temporal de MFA: Usuario #32')
    const tipo = (despues: Record<string, unknown>) => objetivoExportacion(despues, en('es'))
    expect(tipo({ recurso: 'bitacora-auditoria', formato: 'csv' })).toBe('Exportación de datos · Bitácora de auditoría · CSV')
    expect(tipo({ recurso: 'CTA-01', formato: 'PDF' })).toBe('Exportación de datos · Estado de cuenta · PDF')
    expect(tipo({ recurso: 'libro-mayor-1.1.01' })).toBe('Exportación de datos · Libro mayor 1.1.01')
    expect(tipo({ recurso: 'REP-PROPIO', formato: 'CSV' })).toBe('Exportación de datos · REP-PROPIO · CSV')
    expect(tipo({ recurso: 'tib-12', formato: 'CSV' })).toBe('Exportación de datos · Interbancarias #12 · CSV')
    expect(tipo({})).toBe('Exportación de datos')
    const etiquetas = (huella: string) => datosExportacion({ idObjetivo: s.idObjetivo, despues: { recurso: 'clientes', huella } }, en('es')).map(d => d.etiqueta)
    expect(etiquetas(s.idObjetivo)).toEqual(['Tipo de exportación', 'Identificador técnico'])
    expect(etiquetas('otra')).toEqual(['Tipo de exportación', 'Huella del contenido', 'Identificador técnico'])
  })

  it('la absorción y las operaciones del historial no muestran códigos internos', () => {
    expect(idLegible('Absorcion', '1', en('es'))).toBe('registro n.º 1')
    expect(etiquetaOperacion('PAR-ABSORCION', en('es'))).toBe('Absorber otra entidad')
    expect(etiquetaOperacion('PAR-ABSORCION', en('en'))).toBe('Take over another entity')
    expect(idLegible('ClienteFusion', '10', en('es'))).toBe('cliente #10')
    expect(etiquetaOperacion('CLI-FUSION', en('en'))).toBe('Merge two records of one client')
    expect(etiquetaOperacion('NUEVA-SIN-NOMBRE', en('es'))).toBe('NUEVA-SIN-NOMBRE')
    // Herramienta retirada: las solicitudes históricas siguen legibles
    expect(etiquetaOperacion('CON-CORTE-E201', en('es'))).toBe('Corte contable')
    expect(etiquetaObjetivo('E201.PlanCorte', en('es'))).toBe('Corte contable')
  })
})
