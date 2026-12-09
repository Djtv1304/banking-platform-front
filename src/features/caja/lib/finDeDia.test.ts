import { describe, expect, it } from 'vitest'

import type { PuntoFinDeDia } from '@/features/caja/api/caja.contract'
import { fechaConsulta, formatearDia, pendientesOcultos, resumenFinDeDia, rutaPendiente, textoPendiente, type AccesoPendientes } from '@/features/caja/lib/finDeDia'

const nada: AccesoPendientes = { bandejaCierres: false, bandejaDotaciones: false, bovedas: false, solicitudesBoveda: false, aprobaciones: false }
const todo: AccesoPendientes = { bandejaCierres: true, bandejaDotaciones: true, bovedas: true, solicitudesBoveda: true, aprobaciones: true }

const punto = (estado: PuntoFinDeDia['estado']): PuntoFinDeDia => ({ codigo: 'X', nombre: 'X', estado, cantidad: null, detalle: null, pendientes: [] })

describe('pendientes del fin de día', () => {
  it('nombra cada pendiente con su número', () => {
    expect(textoPendiente({ tipo: 'SOLICITUD_DOTACION', id: 7 })).toBe('Solicitud de dotación 7')
    expect(textoPendiente({ tipo: 'NUEVO_TIPO', id: 3 })).toBe('Nuevo tipo 3')
  })

  it('lleva cada pendiente a la pantalla donde se resuelve', () => {
    expect(rutaPendiente({ tipo: 'JORNADA', id: 11 }, todo)).toBe('/caja/cierres')
    expect(rutaPendiente({ tipo: 'SOLICITUD_DOTACION', id: 7 }, todo)).toBe('/caja/dotaciones')
    expect(rutaPendiente({ tipo: 'BOVEDA', id: 2 }, todo)).toBe('/bovedas/2')
    expect(rutaPendiente({ tipo: 'SOLICITUD_BOVEDA', id: 5 }, todo)).toBe('/bovedas/solicitudes/5')
    expect(rutaPendiente({ tipo: 'SOLICITUD_APROBACION', id: 9 }, todo)).toBe('/aprobaciones/9')
  })

  it('sin acceso o con un tipo desconocido queda como texto', () => {
    for (const tipo of ['JORNADA', 'SOLICITUD_DOTACION', 'BOVEDA', 'SOLICITUD_BOVEDA', 'SOLICITUD_APROBACION']) {
      expect(rutaPendiente({ tipo, id: 1 }, nada)).toBeNull()
    }
    expect(rutaPendiente({ tipo: 'NUEVO_TIPO', id: 1 }, todo)).toBeNull()
  })

  it('cuenta los que el backend no mandó en la lista', () => {
    expect(pendientesOcultos({ cantidad: 53, pendientes: Array.from({ length: 50 }, (_, id) => ({ tipo: 'JORNADA', id })) })).toBe(3)
    expect(pendientesOcultos({ cantidad: null, pendientes: [] })).toBe(0)
  })
})

describe('resumen del fin de día', () => {
  it('el día cerrado manda sobre lo demás', () => {
    expect(resumenFinDeDia({ diaCerrado: true, listo: false, puntos: [punto('FALLIDO')] }).texto).toBe('Día cerrado')
  })

  it('lo que no se pudo verificar no cuenta como pendiente', () => {
    expect(resumenFinDeDia({ diaCerrado: false, listo: true, puntos: [punto('OK'), punto('NO_DISPONIBLE')] }).texto).toBe('Lista para cerrar el día')
    expect(resumenFinDeDia({ diaCerrado: false, listo: false, puntos: [punto('FALLIDO'), punto('NO_DISPONIBLE')] }).texto).toBe('Falta 1 punto')
    expect(resumenFinDeDia({ diaCerrado: false, listo: false, puntos: [punto('FALLIDO'), punto('FALLIDO')] }).texto).toBe('Faltan 2 puntos')
  })
})

describe('fecha del fin de día', () => {
  it('vacía es el día en curso y un borrador incompleto no se consulta', () => {
    expect(fechaConsulta('')).toBe('')
    expect(fechaConsulta('2026-12-01')).toBe('2026-12-01')
    expect(fechaConsulta('01/12/')).toBeNull()
  })

  it('no se corre un día por la zona horaria', () => {
    expect(formatearDia('2026-12-01')).toBe('1 de diciembre de 2026')
  })
})
