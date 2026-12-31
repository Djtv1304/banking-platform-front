import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { aportesAutomaticosKey, type AportesAutomaticos } from '@/features/cuenta/api/aportes-automaticos.api'
import { AporteAutomatico } from '@/features/cuenta/components/AporteAutomatico'
import { NuevoAporteAutomatico } from '@/features/cuenta/components/NuevoAporteAutomatico'
import type { Language } from '@/shared/i18n/language-store'
import { TranslationScope } from '@/shared/i18n/translation-scope'

const h = vi.hoisted(() => ({ roles: [] as string[] }))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', () => ({
  useAuthStore: (leer: (s: unknown) => unknown) => leer({ user: { roles: h.roles } }),
  usePuedeFuncion: (_: string, anterior: boolean) => anterior,
}))

const autorizacion: AportesAutomaticos['autorizaciones'][number] = {
  idAporteAutomatico: 1, idCuentaAhorro: 8, modalidad: 'DIA_FIJO', dia: 15, idCredito: null, monto: '5.00',
  vigenciaDesde: '2027-01-01', vigenciaHasta: '2028-12-31', idArchivo: 3, estado: 'PENDIENTE', registradaPorMi: false, motivoSuspension: null,
}
const cobro: AportesAutomaticos['cobros'][number] = {
  idCobro: 4, periodo: 202701, monto: '5.00', estado: 'COBRADO', codigoMotivo: null, intentos: 1, ultimoIntento: '2027-01-15', idTransaccion: 90,
}

function mostrar(datos: AportesAutomaticos, idioma: Language = 'es') {
  const cliente = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  cliente.setQueryData(aportesAutomaticosKey(7), datos)
  return renderToStaticMarkup(
    <TranslationScope.Provider value={idioma}><QueryClientProvider client={cliente}>
      <AporteAutomatico idCuenta={7} idCliente={42} />
    </QueryClientProvider></TranslationScope.Provider>,
  )
}
beforeEach(() => { h.roles = ['SUPERVISOR'] })

describe('GOB-I03 · aporte automático', () => {
  it('ofrece crearlo solo a quien puede registrar y cuando no hay otro en curso', () => {
    expect(mostrar({ autorizaciones: [], cobros: [] })).not.toContain('Crear aporte automático')
    h.roles = ['ASESOR']
    expect(mostrar({ autorizaciones: [], cobros: [] })).toContain('Crear aporte automático')
    expect(mostrar({ autorizaciones: [autorizacion], cobros: [] })).not.toContain('Crear aporte automático')
    expect(mostrar({ autorizaciones: [{ ...autorizacion, estado: 'SUSPENDIDA' }], cobros: [] })).toContain('Crear aporte automático')
  })

  it('no deja verificar a quien lo registró', () => {
    expect(mostrar({ autorizaciones: [autorizacion], cobros: [] })).toContain('>Verificar<')
    const propia = mostrar({ autorizaciones: [{ ...autorizacion, registradaPorMi: true }], cobros: [] })
    expect(propia).not.toContain('>Verificar<')
    expect(propia).toContain('Otra persona debe verificar')
  })

  it('una autorización terminada no se puede suspender', () => {
    expect(mostrar({ autorizaciones: [{ ...autorizacion, estado: 'ACTIVA' }], cobros: [] })).toContain('>Suspender<')
    expect(mostrar({ autorizaciones: [{ ...autorizacion, estado: 'VENCIDA' }], cobros: [] })).not.toContain('>Suspender<')
  })

  it('explica por qué no se cobró y solo reversa lo cobrado', () => {
    h.roles = ['ASESOR']
    const sinFondos = mostrar({ autorizaciones: [], cobros: [{ ...cobro, estado: 'PENDIENTE', codigoMotivo: 'SIN_FONDOS', idTransaccion: null }] })
    expect(sinFondos).toContain('no tiene fondos suficientes')
    expect(sinFondos).toContain('Se reintentará')
    expect(sinFondos).not.toContain('>Reversar<')
    expect(mostrar({ autorizaciones: [], cobros: [{ ...cobro, estado: 'OMITIDO', codigoMotivo: 'TOPE_APORTES_EXCEDIDO', idTransaccion: null }] })).toContain('supera el tope')
    expect(mostrar({ autorizaciones: [], cobros: [cobro] })).toContain('>Reversar<')
  })

  it('un código desconocido no se muestra crudo', () => {
    const html = mostrar({ autorizaciones: [], cobros: [{ ...cobro, estado: 'OMITIDO', codigoMotivo: 'ALGO_NUEVO', idTransaccion: null }] })
    expect(html).not.toContain('ALGO_NUEVO')
    expect(html).toContain('revísalo con un supervisor')
  })

  it('en inglés', () => {
    expect(mostrar({ autorizaciones: [{ ...autorizacion, estado: 'ACTIVA' }], cobros: [cobro] }, 'en')).toContain('Automatic contribution')
  })

  it('sin documento firmado indica dónde subirlo', () => {
    const cliente = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
    cliente.setQueryData([...aportesAutomaticosKey(7), 'opciones'], { cuentas: [{ idCuenta: 8, terminacion: '0008', producto: 'Ahorro' }], creditos: [], documentos: [] })
    const html = renderToStaticMarkup(<QueryClientProvider client={cliente}><MemoryRouter>
      <NuevoAporteAutomatico idCuenta={7} idCliente={42} onCerrar={() => {}} />
    </MemoryRouter></QueryClientProvider>)
    expect(html).toContain('Falta la autorización de débito firmada')
    expect(html).toContain('/clientes-busqueda/42')
    expect(html).toContain('····0008')
  })
})
