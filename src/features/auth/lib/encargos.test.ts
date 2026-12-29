import { describe, expect, it } from 'vitest'

import { puedeDelegarse, rutaDelegada } from '@/features/auth/lib/encargos'

describe('PAR-I06 · pantallas que abre un encargo', () => {
  it('cada acción abre solo su bandeja', () => {
    const cuadre = new Set(['caja.cuadre.autorizar'])
    expect(rutaDelegada('/caja/cierres', cuadre)).toBe(true)
    expect(rutaDelegada('/caja/dotaciones', cuadre)).toBe(false)
    expect(rutaDelegada('/bovedas/3', cuadre)).toBe(false)
    expect(rutaDelegada('/bovedas/solicitudes/5', new Set(['boveda.movimiento.aprobar']))).toBe(true)
    expect(rutaDelegada('/creditos/desembolsos', new Set(['creditos.solicitud.resolver']))).toBe(false)
  })

  it('la devolución se confirma desde las dos bandejas de caja', () => {
    const devolucion = new Set(['caja.devolucion.confirmar'])
    expect(rutaDelegada('/caja/dotaciones', devolucion) && rutaDelegada('/Caja/Cierres/', devolucion)).toBe(true)
  })

  it('una acción desconocida o una ruta ajena no abren nada', () => {
    expect(rutaDelegada('/bovedas', new Set(['otra.accion']))).toBe(false)
    expect(puedeDelegarse('/clientes-busqueda')).toBe(false)
    expect(puedeDelegarse('/caja/dotaciones')).toBe(true)
  })
})
