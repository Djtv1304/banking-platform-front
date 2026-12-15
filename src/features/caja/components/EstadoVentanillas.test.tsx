import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { ApiError } from '@/shared/api'
import { estadoVentanillas } from '@/features/caja/components/EstadoVentanillas'
import type { VentanillasAbiertas } from '@/features/caja/hooks/useVentanillasAbiertas'

type Estado = Parameters<typeof estadoVentanillas>[0]
const lista = { isPending: false, isError: false, isFetching: false, refetch: vi.fn() }
const base = (cambios: Partial<Record<keyof Estado, unknown>> = {}): Estado => ({
  contexto: { ...lista, data: { idAgencia: '001' } },
  idAgencia: '001',
  consulta: { ...lista, data: { items: [] } },
  jornadas: [],
  ...cambios,
}) as unknown as Estado
const texto = (estado: Estado) => renderToStaticMarkup(<>{estadoVentanillas(estado)}</>)

describe('estado de las bandejas del supervisor', () => {
  it('espera a conocer la agencia operativa', () => {
    expect(texto(base({ contexto: { ...lista, isPending: true }, idAgencia: null }))).toContain('Verificando tu agencia operativa')
  })

  it('muestra el error del contexto de agencias con reintento', () => {
    const contexto = { ...lista, isError: true, error: new ApiError('caído', 503, 'X') }
    const html = texto(base({ contexto, idAgencia: null }))
    expect(html).toContain('Reintentar')
  })

  it('sin agencia operativa pide elegirla en vez de consultar todas', () => {
    expect(texto(base({ idAgencia: null }))).toContain('Elige tu agencia operativa')
  })

  it('distingue la carga, el error y la agencia sin jornadas', () => {
    expect(texto(base({ consulta: { ...lista, isPending: true } }))).toContain('Buscando las jornadas abiertas')
    const error = { ...lista, isError: true, error: new ApiError('No tiene acceso a esa agencia.', 403, 'SIN_ACCESO_AGENCIA') }
    expect(texto(base({ consulta: error }))).toContain('No tienes acceso a la agencia')
    expect(texto(base())).toContain('No hay jornadas de caja abiertas en tu agencia.')
  })

  it('con jornadas deja que la bandeja muestre su contenido', () => {
    const jornadas = [{ idJornadaCaja: 55 }] as unknown as VentanillasAbiertas['jornadas']
    expect(estadoVentanillas(base({ jornadas }))).toBeNull()
  })
})
