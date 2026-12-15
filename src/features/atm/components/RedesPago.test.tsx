import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { RedesPago } from '@/features/atm/components/RedesPago'

vi.mock('@/shared/ui', () => ({
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: () => <div />,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  DialogoConfirmacion: () => <span />,
}))
vi.mock('@/features/catalogos', () => ({
  useRedes: () => ({ data: [{ idRed: 1, codigoRed: 'VISA', nombre: 'Visa' }, { idRed: 9, codigoRed: 'OTRA', nombre: 'Otra' }] }),
}))
vi.mock('@/features/contabilidad/hooks/usePlanCuentas', () => ({ usePlanCuentas: () => ({ data: [] }) }))
vi.mock('@/features/atm/hooks/useAtm', () => ({
  usePartidasRed: () => ({ isPending: false, isError: false, data: { abiertasPorRed: [{ idRed: 1, codigoRed: 'VISA', porCobrar: '10.00', porPagar: '2.50' }] } }),
  useImportarLiquidacion: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useAplicarLiquidacion: () => ({ isPending: false, isError: false, isSuccess: false, mutate: vi.fn() }),
}))

describe('Redes de pago', () => {
  it('con permiso muestra importar, solo las redes conocidas y el total por red', () => {
    const salida = renderToStaticMarkup(<RedesPago puedeLiquidar />)
    expect(salida).toContain('Importar')
    expect(salida).toContain('VISA')
    expect(salida).not.toContain('OTRA')
    expect(salida).toContain('$ 10.00')
    expect(salida).toContain('$ 2.50')
  })
  it('sin permiso solo consulta las partidas', () => {
    const salida = renderToStaticMarkup(<RedesPago puedeLiquidar={false} />)
    expect(salida).not.toContain('Importar')
    expect(salida).toContain('Partidas abiertas por red')
  })
})
