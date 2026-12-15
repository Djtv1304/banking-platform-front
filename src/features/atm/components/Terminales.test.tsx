import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { Terminales } from '@/features/atm/components/Terminales'
import { PERMISOS } from '@/shared/lib/permisos'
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
}))

const PERMISOS_POR_ROL: Record<string, string[]> = {
  ADMIN: [PERMISOS.atmConsultar, PERMISOS.atmOperar, PERMISOS.atmAdministrar],
  SUPERVISOR: [PERMISOS.atmConsultar, PERMISOS.atmOperar],
  AUDITOR: [PERMISOS.atmConsultar],
  CAJERO: [],
}
const html = (rol: string) => {
  const acceso = accesoAtm(PERMISOS_POR_ROL[rol])
  return renderToStaticMarkup(<Terminales puedeCambiar={acceso.operar} administrar={acceso.administrar} />)
}

describe('Terminales (ATM)', () => {
  it('«Nuevo ATM» solo aparece para ADMIN', () => {
    expect(html('ADMIN')).toContain('Nuevo ATM')
    expect(html('SUPERVISOR')).not.toContain('Nuevo ATM')
  })
  it('el cajero de ventanilla sin permisos no ve acciones ni «Nuevo ATM»', () => {
    const salida = html('CAJERO')
    expect(salida).not.toContain('Nuevo ATM')
    expect(salida).not.toContain('<select')
  })
  it('el auditor consulta pero no cambia estado', () => {
    expect(html('AUDITOR')).not.toContain('<select')
    expect(html('SUPERVISOR')).toContain('<select')
  })
  it('el cambio de estado exige motivo', () => {
    const salida = html('SUPERVISOR')
    expect(salida).toContain('&quot;obligatorio&quot;:true')
    expect(salida).toContain('&quot;minimo&quot;:5')
  })
})
