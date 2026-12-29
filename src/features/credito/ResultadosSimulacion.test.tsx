import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { ResultadosSimulacion } from '@/features/credito/SimuladorCredito'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const cuota = { capital: 83.33, interes: 1.67, valor: 85 }

describe('plan simulado (PAR-I03, #869)', () => {
  it('muestra la fecha movida junto a la que tocaba, y nada extra en las demás cuotas', () => {
    const html = renderToStaticMarkup(<ResultadosSimulacion plan={{
      cuotaReferencial: 85, totalIntereses: 3.34, totalSeguros: 0, totalImpuestos: 0,
      plan: [
        { ...cuota, numero: 1, vencimiento: '2027-05-03', vencimientoOriginal: '2027-05-01' },
        { ...cuota, numero: 2, vencimiento: '2027-06-01' },
      ],
    }} />)
    const filas = html.split('<tr>')
    expect(filas.find((fila) => fila.includes('2027-05-03'))).toContain('Movido desde el 2027-05-01')
    expect(filas.find((fila) => fila.includes('2027-06-01'))).not.toContain('Movido')
  })
})
