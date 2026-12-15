import { skipToken } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn() },
}))

import { apiClient } from '@/shared/api'
import { JORNADAS_ABIERTAS_MAXIMAS, listarJornadasAbiertas } from '@/features/caja/api/caja.api'
import { CAJA_KEY, opcionesJornadasAbiertas } from '@/features/caja/hooks/useCaja'

const get = vi.mocked(apiClient.get)
const pagina = { items: [], page: 1, pageSize: JORNADAS_ABIERTAS_MAXIMAS, total: 0 }

beforeEach(() => {
  get.mockReset()
  get.mockResolvedValue({ data: pagina, status: 200 })
})

describe('jornadas abiertas de las bandejas del supervisor', () => {
  it('pide solo las de la agencia operativa', async () => {
    await listarJornadasAbiertas('001')
    expect(get).toHaveBeenCalledWith('/api/v1/caja/jornadas', {
      params: { estado: 'ABIERTA', idAgencia: '001', pageSize: String(JORNADAS_ABIERTAS_MAXIMAS) },
      signal: undefined,
    })
  })

  it('cada agencia operativa es una consulta distinta dentro de Caja', () => {
    const una = opcionesJornadasAbiertas('001').queryKey
    const otra = opcionesJornadasAbiertas('002').queryKey
    expect(una).not.toEqual(otra)
    expect(una.slice(0, CAJA_KEY.length)).toEqual([...CAJA_KEY])
  })

  it('sin agencia operativa no consulta ninguna jornada, tampoco todas', () => {
    expect(opcionesJornadasAbiertas(null).queryFn).toBe(skipToken)
    expect(get).not.toHaveBeenCalled()
  })

  it('con agencia operativa consulta esa agencia', async () => {
    const { queryFn } = opcionesJornadasAbiertas('002')
    expect(queryFn).not.toBe(skipToken)
    if (typeof queryFn !== 'function') throw new Error('Se esperaba una consulta')
    await queryFn({ signal: new AbortController().signal } as Parameters<typeof queryFn>[0])
    expect(get.mock.calls[0][1]).toMatchObject({ params: { idAgencia: '002' } })
  })
})
