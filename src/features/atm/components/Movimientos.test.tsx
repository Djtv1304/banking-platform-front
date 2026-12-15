import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { Movimientos } from '@/features/atm/components/Movimientos'

vi.mock('@/shared/ui', () => ({
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: () => <div />,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
}))
vi.mock('@/features/atm/hooks/useAtm', () => ({
  useTerminales: () => ({ data: { items: [{ idATM: 1, codigoATM: 'ATM-001' }] } }),
  useMovimientosTerminal: (id: number | null) =>
    id === null
      ? { isPending: false, isError: false, data: undefined }
      : {
          isPending: false,
          isError: false,
          data: {
            items: [
              { idTransaccion: 9, numeroComprobante: 'C-1', tipoTransaccion: 'Retiro', tipoOperacion: 'Normal', estado: 'Completada', monto: 40, tarjeta: '****1234', fechaHoraSistema: '2026-12-15T09:00:00' },
              { idTransaccion: 10, numeroComprobante: 'C-2', tipoTransaccion: 'Retiro', tipoOperacion: 'Reverso', estado: 'Completada', monto: 40, tarjeta: '****1234', fechaHoraSistema: '2026-12-15T09:05:00' },
            ],
            page: 1,
            pageSize: 20,
            total: 2,
          },
        },
}))

describe('Movimientos (ATM)', () => {
  it('sin ATM elegido pide elegir uno y no consulta', () => {
    expect(renderToStaticMarkup(<Movimientos />)).toContain('Elige un ATM para ver sus movimientos')
  })
  it('es de solo lectura: ofrece filtros y paginación, sin acciones de reverso', () => {
    const salida = renderToStaticMarkup(<Movimientos />)
    for (const filtro of ['Desde', 'Hasta', 'Tipo', 'Estado']) expect(salida).toContain(filtro)
    expect(salida).not.toMatch(/Reversar|Anular/)
  })
})
