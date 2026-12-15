import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { Terminales } from '@/features/atm/components/Terminales'
import { accesoAtm } from '@/features/atm/lib/acceso'

vi.mock('@/shared/ui', () => ({
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: () => <div />,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  DialogoConfirmacion: (p: { motivo?: { obligatorio?: boolean; minimo?: number } }) => <span data-motivo={JSON.stringify(p.motivo ?? null)} />,
}))
vi.mock('@/features/atm/hooks/useAtm', () => ({
  useTerminales: () => ({
    isPending: false,
    isError: false,
    data: { items: [{ idATM: 1, codigoATM: 'ATM-001', tipoTerminal: 'ATM', idCanal: 1, idAgencia: '01', ubicacion: 'Matriz', estado: 'A' }], page: 1, pageSize: 50 },
  }),
  useGavetas: () => ({ isPending: false, isError: false, data: [] }),
  useCambiarEstado: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useCrearTerminal: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useConfigurarGaveta: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  usePedirEfectivo: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
}))

const html = (rol: string) => renderToStaticMarkup(<Terminales acceso={accesoAtm([rol])} />)

describe('Terminales (ATM)', () => {
  it('«Nuevo ATM» solo aparece para ADMIN', () => {
    expect(html('ADMIN')).toContain('Nuevo ATM')
    expect(html('SUPERVISOR')).not.toContain('Nuevo ATM')
  })
  it('«Pedir efectivo» aparece para SUPERVISOR y ADMIN', () => {
    expect(html('SUPERVISOR')).toContain('Pedir efectivo')
    expect(html('ADMIN')).toContain('Pedir efectivo')
    expect(html('CAJERO')).not.toContain('Pedir efectivo')
  })
  it('el cambio de estado exige motivo', () => {
    const salida = html('SUPERVISOR')
    expect(salida).toContain('&quot;obligatorio&quot;:true')
    expect(salida).toContain('&quot;minimo&quot;:5')
  })
})
