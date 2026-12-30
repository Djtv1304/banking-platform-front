import { describe, expect, it } from 'vitest'
import { compararDirectorio } from '@/features/aprobaciones/lib/comparacionDirectorio'

const antes = {
  roles: ['CAJERO', 'ASESOR'], estado: 'Activo', agencia: '001',
  desde: '2026-12-01T05:00:00Z', hasta: null, soporte: false,
}
const despues = { ...antes, accion: 'Cambio', roles: ['ASESOR', 'CAJERO'], desde: '2026-12-01T00:00:00-05:00' }

describe('SEG-DIRECTORIO · comparación de fotos', () => {
  it('compara conjuntos e instantes y conserva campos iguales', () => {
    const cambio = compararDirectorio({ antes, despues })
    expect(cambio.completa).toBe(true)
    expect(cambio.filas).toHaveLength(6)
    expect(cambio.filas.every(fila => fila.anterior === fila.propuesta)).toBe(true)
    expect(cambio.filas).toContainEqual(expect.objectContaining({ campo: 'soporte', anterior: 'No' }))
  })

  it('distingue ausencia histórica, fin abierto y fecha sin zona', () => {
    const cambio = compararDirectorio({ antes: { desde: '2026-12-01T05:00:00' }, despues })
    expect(cambio.completa).toBe(false)
    expect(cambio.filas.every(fila => fila.anterior === 'Información histórica no disponible')).toBe(true)
    expect(cambio.filas).toContainEqual(expect.objectContaining({ campo: 'hasta', propuesta: 'Sin fecha límite' }))
  })

  it('presenta la invitación, agencia principal y asignaciones de un alta', () => {
    const alta = { ...despues, accion: 'Alta', existe: true, roles: ['ASESOR'], estado: 'Invitado', agencias: ['002', '001'] }
    const cambio = compararDirectorio({ antes: { existe: false }, despues: alta })
    expect(cambio.completa).toBe(true)
    expect(cambio.filas.every(fila => fila.anterior === 'Cuenta nueva')).toBe(true)
    expect(cambio.filas.map(fila => fila.propuesta)).toEqual(expect.arrayContaining(['Invitado', '001', '001, 002', 'ASESOR']))
    expect(compararDirectorio({ antes: {}, despues: alta }).completa).toBe(false)
  })

  it('exige fin inmediato y revocación al dar de baja', () => {
    const baja = { ...antes, accion: 'Baja', roles: [], estado: 'Inactivo', finInmediato: true, revocarAgencias: true }
    const cambio = compararDirectorio({ antes, despues: baja })
    expect(cambio.completa).toBe(true)
    expect(cambio.filas.map(fila => fila.propuesta)).toEqual(expect.arrayContaining(['Sin roles', 'Al ejecutar la baja']))
    expect(compararDirectorio({ antes, despues: { ...baja, revocarAgencias: false } }).completa).toBe(false)
  })
})
