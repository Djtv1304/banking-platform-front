import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Jornada } from '@/features/caja/api/caja.contract'

const estado = vi.hoisted(() => ({
  contexto: {} as Record<string, unknown>,
  jornadas: [] as unknown[],
  llamadas: { jornadas: [] as unknown[], bovedas: [] as unknown[], cajas: [] as unknown[] },
}))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/catalogos', () => ({ useDenominaciones: () => ({ data: [] }) }))
vi.mock('@/features/caja/hooks/useAgenciasCaja', () => ({ useContextoAgencias: () => estado.contexto }))
vi.mock('@/features/caja/hooks/useCaja', () => ({
  useJornadasAbiertas: (idAgencia: string | null) => {
    estado.llamadas.jornadas.push(idAgencia)
    return idAgencia ? { data: { items: estado.jornadas } } : { data: undefined, isPending: true }
  },
  useBovedasAgencia: (idAgencia: string, habilitado: boolean) => {
    estado.llamadas.bovedas.push([idAgencia, habilitado])
    return { data: habilitado ? [{ idBoveda: 4, codigoBoveda: `BOV-${idAgencia}` }] : undefined }
  },
  useCajasFisicas: (habilitado: boolean) => {
    estado.llamadas.cajas.push(habilitado)
    return { data: [{ idCajaFisica: 18, codigoCaja: 'CAJA001' }] }
  },
}))

import { useVentanillasAbiertas } from '@/features/caja/hooks/useVentanillasAbiertas'

const jornada = (idJornadaCaja: number, idAgencia: string): Jornada => ({
  idJornadaCaja, idUsuario: 4, idCajaFisica: 18, idAgencia, estado: 'ABIERTA',
  fechaHoraApertura: '2026-12-15T08:30:00-05:00', fechaHoraCierre: null, dineroInicial: 0,
})

type Ventanillas = ReturnType<typeof useVentanillasAbiertas>
function Sonda({ alUsar }: Readonly<{ alUsar: (ventanillas: Ventanillas) => void }>) {
  alUsar(useVentanillasAbiertas())
  return null
}
const usar = () => {
  const resultados: Ventanillas[] = []
  renderToStaticMarkup(<Sonda alUsar={(ventanillas) => resultados.push(ventanillas)} />)
  return resultados[0]
}

beforeEach(() => {
  estado.jornadas = []
  estado.llamadas = { jornadas: [], bovedas: [], cajas: [] }
})

describe('ventanillas abiertas de la agencia operativa', () => {
  it('consulta las jornadas y la bóveda de la agencia operativa de la sesión', () => {
    estado.contexto = { data: { idAgencia: '001', agenciasPermitidas: [] }, isPending: false }
    // Aunque la primera jornada fuera de otra agencia, la bóveda es la de la agencia operativa
    estado.jornadas = [jornada(55, '002')]
    const ventanillas = usar()
    expect(estado.llamadas.jornadas).toEqual(['001'])
    expect(estado.llamadas.bovedas).toEqual([['001', true]])
    expect(ventanillas.idAgencia).toBe('001')
    expect(ventanillas.nombreBoveda(4)).toBe('BOV-001')
    expect(ventanillas.ventanilla(55)).toMatch(/CAJA001/)
  })

  it('mientras no se conoce la agencia operativa no consulta jornadas, bóvedas ni cajas', () => {
    estado.contexto = { data: undefined, isPending: true }
    const ventanillas = usar()
    expect(estado.llamadas.jornadas).toEqual([null])
    expect(estado.llamadas.bovedas).toEqual([['', false]])
    expect(estado.llamadas.cajas).toEqual([false])
    expect(ventanillas.jornadas).toEqual([])
  })

  it('una sesión sin agencia operativa elegida tampoco consulta', () => {
    estado.contexto = { data: { idAgencia: null, requiereSeleccionAgencia: true, agenciasPermitidas: [] }, isPending: false }
    const ventanillas = usar()
    expect(estado.llamadas.jornadas).toEqual([null])
    expect(ventanillas.idAgencia).toBeNull()
  })
})
