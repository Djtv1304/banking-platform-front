import { describe, expect, it } from 'vitest'
import { canalesSinCupo, mensajeSinCupo, resumenCupos } from '@/features/organizacion/lib/cupos-canal'
import type { CupoCanal } from '@/features/organizacion/api/productos.contract'
import type { EntradaCupoVigencia } from '@/features/organizacion/api/programacion.contract'

const canal = (idCanal: number, codigoCanal: string, nombreCanal: string, habilitado: boolean): CupoCanal => ({ idCanal, codigoCanal, nombreCanal, habilitado })
const fila = (idCanal: number, nombreCanal: string, habilitado: boolean, diario = '100'): EntradaCupoVigencia => ({ idCanal, codigoCanal: nombreCanal, nombreCanal, habilitado, cupoDiarioMaximo: diario, cupoMensualMaximo: '500', montoMaxTransaccion: '50', maxTransaccionesDia: '5' })

describe('canalesSinCupo', () => {
  it('señala el canal faltante si hay cupo en otro', () => {
    const r = canalesSinCupo([canal(1, 'WEB', 'Web', true), canal(2, 'ATM', 'Cajero automático (ATM)', false)])
    expect(r.map((c) => c.codigoCanal)).toEqual(['ATM'])
    expect(mensajeSinCupo(r[0])).toBe('Sin cupo para Cajero automático (ATM): las operaciones en ATM serán rechazadas.')
  })
  it('no señala nada si ningún canal tiene cupo', () => {
    expect(canalesSinCupo([canal(1, 'WEB', 'Web', false), canal(2, 'ATM', 'ATM', false)])).toEqual([])
  })
})

describe('resumenCupos', () => {
  it('agregar ATM deja los demás sin cambios', () => {
    const vigente = [fila(1, 'Web', true), fila(2, 'ATM', false)]
    expect(resumenCupos(vigente, [fila(1, 'Web', true), fila(2, 'ATM', true)])).toEqual({ agregan: ['ATM'], quitan: [], modifican: [], sinCambios: ['Web'] })
  })
  it('detecta quitar y modificar', () => {
    const vigente = [fila(1, 'Web', true), fila(2, 'ATM', true)]
    expect(resumenCupos(vigente, [fila(1, 'Web', true, '200'), fila(2, 'ATM', false)])).toMatchObject({ modifican: ['Web'], quitan: ['ATM'] })
  })
})
