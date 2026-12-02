import { beforeEach, describe, expect, it, vi } from 'vitest'

// El barril de bóveda trae sus páginas, que leen el tema del navegador
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

import { apiClient, ApiError } from '@/shared/api'
import { devolverEfectivo, mensajeErrorCaja, obtenerCuadre } from '@/features/caja/api/caja.api'
import { conteoSchema, cuadreSchema, generarCuadreSchema, registrarDevolucionSchema, type Cuadre } from '@/features/caja/api/caja.contract'
import { conteoFormSchema, devolucionFormSchema, estadoCuadre, pasoCuadre, renglonesHoja, textoDiferencia } from '@/features/caja/lib/cuadre'

const CUADRE: Cuadre = {
  idCuadreCaja: 9,
  idJornadaCaja: 3,
  fechaHoraCuadre: '2026-12-02T22:00:00Z',
  saldoInicial: 500,
  totalDotaciones: 200,
  totalDepositos: 150.25,
  totalRetiros: 100,
  totalPagos: 0,
  totalDevolucionesBoveda: 0,
  saldoEsperado: 750.25,
  saldoFinalFisico: null,
  diferenciaDinero: null,
  estadoCuadre: 'PENDIENTE',
  idAutorizadoPor: null,
  observaciones: null,
}

const respuesta = (data: unknown, status = 200) => ({ data, status })

beforeEach(() => vi.mocked(apiClient.put).mockReset())

describe('paso del cuadre', () => {
  it('sigue el orden que exige el back y se retoma desde lo que guarda', () => {
    expect(pasoCuadre(null)).toBe('iniciar')
    expect(pasoCuadre(CUADRE)).toBe('contar')
    expect(pasoCuadre({ ...CUADRE, saldoFinalFisico: 745.25, diferenciaDinero: -5 })).toBe('devolver')
    expect(pasoCuadre({ ...CUADRE, saldoFinalFisico: 0, diferenciaDinero: -5 })).toBe('autorizar')
    expect(pasoCuadre({ ...CUADRE, saldoFinalFisico: 0, diferenciaDinero: -5, idAutorizadoPor: 12 })).toBe('cerrar')
    expect(pasoCuadre({ ...CUADRE, saldoFinalFisico: 0, diferenciaDinero: 0.001 })).toBe('cerrar')
  })

  it('nombra el resultado y la diferencia', () => {
    expect(estadoCuadre(' faltante ')).toEqual({ texto: 'Faltante', tono: 'peligro' })
    expect(estadoCuadre('OTRO').texto).toBe('OTRO')
    expect(textoDiferencia(null)).toBe('Sin contar')
    expect(textoDiferencia(0)).toBe('Sin diferencia')
    expect(textoDiferencia(-5)).toMatch(/^Faltante de \$\s?5,00$/)
    expect(textoDiferencia(2.5)).toMatch(/^Sobrante de \$\s?2,50$/)
    expect(renglonesHoja(CUADRE).map((r) => r.signo)).toEqual(['', '+', '+', '+', '−', '−'])
  })
})

describe('contrato del cuadre', () => {
  it('lee el cuadre con totales en null y rechaza bodies con campos que el back no conoce', () => {
    expect(cuadreSchema.parse({ ...CUADRE, totalPagos: null }).totalPagos).toBeNull()
    expect(generarCuadreSchema.parse({})).toEqual({})
    expect(conteoSchema.safeParse({ saldoFinalFisico: -1 }).success).toBe(false)
    expect(conteoSchema.safeParse({ saldoFinalFisico: 0, extra: 1 }).success).toBe(false)
    expect(registrarDevolucionSchema.safeParse({ idCuadreCaja: 9, idBovedaDestino: 1, autorizadoPor: 2, desglose: [] }).success).toBe(false)
  })

  it('sin cuadre todavía devuelve null; otros errores siguen', async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new ApiError('No existe', 404, 'CUADRE_NO_ENCONTRADO'))
    await expect(obtenerCuadre(3)).resolves.toBeNull()
    vi.mocked(apiClient.get).mockRejectedValueOnce(new ApiError('Prohibido', 403, 'FORBIDDEN'))
    await expect(obtenerCuadre(3)).rejects.toThrow('Prohibido')
  })
})

describe('formularios del cuadre', () => {
  const valores = new Map([
    [1, 100],
    [2, 0.25],
  ])

  it('el conteo admite cero piezas pero no texto', () => {
    expect(conteoFormSchema.safeParse({ cantidades: {}, observaciones: '' }).success).toBe(true)
    expect(conteoFormSchema.safeParse({ cantidades: { d1: 'diez' }, observaciones: '' }).success).toBe(false)
  })

  it('la devolución exige bóveda, supervisor y piezas que sumen lo contado', () => {
    const schema = devolucionFormSchema(9, 100.5, valores)
    const form = { idBovedaDestino: '4', autorizadoPor: '12', observacion: ' ', cantidades: { d1: '1', d2: '2' } }
    expect(schema.parse(form)).toEqual({
      idCuadreCaja: 9,
      idBovedaDestino: 4,
      autorizadoPor: 12,
      desglose: [
        { idDenominacion: 1, cantidad: 1 },
        { idDenominacion: 2, cantidad: 2 },
      ],
    })
    const corto = schema.safeParse({ ...form, cantidades: { d1: '1' } })
    expect(corto.error?.issues.map((i) => i.message)).toEqual([expect.stringMatching(/^Las piezas deben sumar lo que contaste/)])
    const sinElegir = schema.safeParse({ ...form, idBovedaDestino: '', autorizadoPor: '' })
    expect(sinElegir.error?.issues.map((i) => i.path[0])).toEqual(['idBovedaDestino', 'autorizadoPor'])
  })
})

describe('devolución a la bóveda', () => {
  const DEVOLUCION = { idCuadreCaja: 9, idBovedaDestino: 4, autorizadoPor: 12, desglose: [{ idDenominacion: 1, cantidad: 7 }] }

  it('después de devolver registra la ventanilla en cero con la observación del conteo', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce(respuesta({ idDevolucionCaja: 1, monto: 700, superaLimiteMaximo: false }, 201))
    vi.mocked(apiClient.put).mockResolvedValueOnce(respuesta({ ...CUADRE, saldoFinalFisico: 0 }))
    await expect(devolverEfectivo(3, DEVOLUCION, 'Billete roto')).resolves.toMatchObject({ idDevolucionCaja: 1 })
    expect(apiClient.put).toHaveBeenCalledWith('/api/v1/caja/jornadas/3/cuadre/conteo', { saldoFinalFisico: 0, observaciones: 'Billete roto' })
  })

  it('si la devolución ya estaba hecha solo falta el nuevo conteo; con otro error no se toca el conteo', async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new ApiError('Ya tiene devolución', 409, 'DB_51113'))
    vi.mocked(apiClient.put).mockResolvedValueOnce(respuesta({ ...CUADRE, saldoFinalFisico: 0 }))
    await expect(devolverEfectivo(3, DEVOLUCION)).resolves.toBeNull()
    expect(apiClient.put).toHaveBeenCalledWith('/api/v1/caja/jornadas/3/cuadre/conteo', { saldoFinalFisico: 0 })

    vi.mocked(apiClient.put).mockClear()
    vi.mocked(apiClient.post).mockRejectedValueOnce(new ApiError('Bóveda inactiva', 409, 'DB_51109'))
    await expect(devolverEfectivo(3, DEVOLUCION)).rejects.toThrow('Bóveda inactiva')
    expect(apiClient.put).not.toHaveBeenCalled()
  })

  it('explica los códigos del cuadre y del cierre', () => {
    expect(mensajeErrorCaja(new ApiError('x', 409, 'CUADRE_DESACTUALIZADO'), 'cerrar')).toMatch(/Vuelve a contar/)
    expect(mensajeErrorCaja(new ApiError('x', 409, 'DB_51106'), 'devolver')).toMatch(/supervisor que no seas tú/)
  })
})
