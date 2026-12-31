import { describe, expect, it } from 'vitest'

import { autorizacionDesde, periodoLegible, vigenciaMaxima, type CamposAporte } from '@/features/cuenta/lib/aporte-automatico'

const HOY = '2026-12-31'
const campos: CamposAporte = {
  cuenta: '8', monto: '5,00', modalidad: 'DIA_FIJO', dia: '15', credito: '', desde: HOY, hasta: '2028-12-31', archivo: '3',
}

describe('GOB-I03 · autorización del aporte automático', () => {
  it('limita la vigencia a dos años, también desde un 29 de febrero', () => {
    expect(vigenciaMaxima(HOY)).toBe('2028-12-31')
    expect(vigenciaMaxima('2028-02-29')).toBe('2030-02-28')
    expect(periodoLegible(202701)).toBe('2027-01')
  })

  it('envía el día o el crédito, nunca los dos', () => {
    expect(autorizacionDesde({ ...campos, credito: '20' }, HOY)).toEqual({
      idCuentaAhorro: 8, monto: '5.00', modalidad: 'DIA_FIJO', dia: 15, idCredito: null,
      vigenciaDesde: HOY, vigenciaHasta: '2028-12-31', idArchivo: 3,
    })
    expect(autorizacionDesde({ ...campos, modalidad: 'CON_CUOTA', credito: '20' }, HOY)).toMatchObject({ dia: null, idCredito: 20 })
  })

  it.each([
    ['sin cuenta', { cuenta: '' }], ['sin documento', { archivo: '' }], ['monto cero', { monto: '0' }],
    ['día 29', { dia: '29' }], ['día vacío', { dia: '' }], ['crédito vacío', { modalidad: 'CON_CUOTA' as const }],
    ['más de dos años', { hasta: '2029-01-01' }], ['empieza ayer', { desde: '2026-12-30', hasta: '2027-12-30' }],
    ['termina antes de empezar', { hasta: '2026-12-01' }],
  ])('rechaza: %s', (_, cambio) => {
    expect(autorizacionDesde({ ...campos, ...cambio }, HOY)).toBeNull()
  })
})
