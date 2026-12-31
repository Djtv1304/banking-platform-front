import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { CierreCuenta } from '@/features/cuenta/components/CierreCuenta'

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (store: { user: { idOrganizacion: string; idUsuario: string } }) => unknown) =>
    selector({ user: { idOrganizacion: 'org_a', idUsuario: 'asesor' } }),
}))

vi.mock('@/shared/ui', () => ({
  Badge: ({ children }: ComponentProps<'span'>) => <span>{children}</span>,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Cargando: () => null,
  ErrorApi: () => null,
}))

function mostrar(puedeCerrar: boolean, puedeLiquidarIntereses: boolean, puedeSolicitar = true) {
  const cliente = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  cliente.setQueryData(['cuentas', 'cierre', 7, '001', 'org_a', 'asesor'], {
    idCuenta: 7,
    puedeCerrar,
    puedeLiquidarIntereses,
    motivos: [{ codigo: 'TRASLADO', nombre: 'Traslado de cuenta' }],
    verificaciones: [{
      codigo: 'sinInteresDevengadoImpago',
      resultado: puedeCerrar ? 'Cumple' : 'Impide',
      detalle: puedeCerrar ? 'No hay intereses pendientes.' : 'Intereses pendientes.',
    }],
  })
  return renderToStaticMarkup(
    <QueryClientProvider client={cliente}>
      <CierreCuenta
        idCuenta={7} agencia="001" cerrada={false} puedeSolicitar={puedeSolicitar}
        puedeConsultarTarjetas={false} puedeRetirar={false} verIntereses={() => {}}
      />
    </QueryClientProvider>,
  )
}

describe('Cierre de cuenta con intereses', () => {
  it('ofrece la liquidación cuando es el único requisito pendiente', () => {
    const salida = mostrar(false, true)
    expect(salida).toContain('Solicitar liquidación de intereses')
    expect(salida).toContain('Ver intereses')
    expect(salida).not.toContain('Solicitar cierre')
  })

  it('solo ofrece el cierre cuando la API confirma los requisitos', () => {
    expect(mostrar(true, false)).toContain('Solicitar cierre')
    expect(mostrar(false, false)).not.toContain('Solicitar cierre')
    expect(mostrar(false, true, false)).not.toContain('Solicitar liquidación de intereses')
  })

  it('muestra los motivos configurados para cierre, pero no para liquidar intereses', () => {
    expect(mostrar(true, false)).toContain('Traslado de cuenta')
    expect(mostrar(false, true)).not.toContain('Traslado de cuenta')
  })
})
