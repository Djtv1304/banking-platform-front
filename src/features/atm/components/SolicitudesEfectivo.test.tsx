import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { SolicitudesEfectivo } from '@/features/atm/components/SolicitudesEfectivo'

vi.mock('@/shared/ui', () => ({
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: () => <div />,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
}))
vi.mock('@/features/atm/hooks/useAtm', () => ({
  useSolicitudesEfectivo: () => ({
    isPending: false,
    isError: false,
    data: [
      { idSolicitud: 7, idATM: 1, idBoveda: 1, tipo: 'Descarga', estado: 'Confirmada', monto: 20, gavetas: [{ numeroGaveta: 1, cantidad: 2 }], solicitadoPor: 1, solicitadoPorNombre: 'Ana Pérez', fechaSolicitud: '2026-12-16T10:05:00', resueltoPor: 2, resueltoPorNombre: 'Luis Mora', fechaResolucion: '2026-12-16T11:30:00' },
    ],
  }),
  useCodigosAtm: () => () => 'ATM-001',
  useConfirmarSolicitud: () => ({ isPending: false, mutate: vi.fn() }),
  useRechazarSolicitud: () => ({ isPending: false, mutate: vi.fn() }),
}))

describe('SolicitudesEfectivo', () => {
  it('muestra número, quién solicitó, quién confirmó y las fechas', () => {
    const salida = renderToStaticMarkup(<SolicitudesEfectivo puedeOperar />)
    expect(salida).toContain('N.º 7')
    expect(salida).toContain('Solicitó: Ana Pérez')
    expect(salida).toContain('2026-12-16 10:05')
    expect(salida).toContain('Confirmó: Luis Mora')
    expect(salida).toContain('2026-12-16 11:30')
  })
})
