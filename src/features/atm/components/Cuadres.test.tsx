import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { Cuadres } from '@/features/atm/components/Cuadres'

vi.mock('@/shared/ui', () => ({
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: () => <div />,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  DialogoConfirmacion: (p: { titulo: string; motivo?: { obligatorio?: boolean; minimo?: number } }) => (
    <span data-titulo={p.titulo} data-motivo={JSON.stringify(p.motivo ?? null)} />
  ),
}))

const base = { idATM: 1, saldoInicial: 100, totalDepositos: 0, totalRetiros: 0, saldoFinalTeorico: 100, diferencia: -10, idUsuarioResponsable: 3 }
let estadoActual = 'CON_DIFERENCIA'
vi.mock('@/features/atm/hooks/useAtm', () => ({
  useCuadres: () => ({ isPending: false, isError: false, data: { items: [{ ...base, idCuadreATM: 9, estadoCuadre: estadoActual, resolucionCierre: estadoActual === 'CERRADO' ? 'Faltante justificado' : null }] } }),
  useTerminales: () => ({ data: { items: [] } }),
  useCodigosAtm: () => () => 'ATM-001',
  useAbrirCuadre: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useRegistrarArqueo: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useIniciarRevision: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useCerrarCuadre: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
}))

const html = (estado: string, puedeOperar: boolean) => {
  estadoActual = estado
  return renderToStaticMarkup(<Cuadres puedeOperar={puedeOperar} />)
}

describe('Cuadres con diferencia', () => {
  it('con atm-operar, CON_DIFERENCIA ofrece «Iniciar revisión»', () => {
    const salida = html('CON_DIFERENCIA', true)
    expect(salida).toContain('Iniciar revisión')
    expect(salida).not.toContain('Cerrar con resolución</button>')
    expect(salida).not.toContain('el backend aún no permite')
  })
  it('con atm-operar, EN_REVISION ofrece cerrar con resolución obligatoria de al menos 10 caracteres', () => {
    const salida = html('EN_REVISION', true)
    expect(salida).toContain('Cerrar con resolución</button>')
    expect(salida).toContain('&quot;obligatorio&quot;:true,&quot;minimo&quot;:10')
  })
  it('sin atm-operar no hay botones', () => {
    expect(html('CON_DIFERENCIA', false)).not.toContain('Iniciar revisión</button>')
    expect(html('EN_REVISION', false)).not.toContain('Cerrar con resolución</button>')
  })
  it('un cuadre cerrado muestra su resolución y ningún botón', () => {
    const salida = html('CERRADO', true)
    expect(salida).toContain('Faltante justificado')
    expect(salida).not.toContain('<button type="button">')
  })
})
