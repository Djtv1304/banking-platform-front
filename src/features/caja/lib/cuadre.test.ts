import { beforeEach, describe, expect, it, vi } from 'vitest'

// El barril de bóveda trae sus páginas, que leen el tema del navegador
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

import { apiClient, ApiError } from '@/shared/api'
import { autorizarCuadre, cancelarDevolucion, confirmarDevolucion, listarSolicitudesDevolucion, mensajeErrorCaja, mensajeErrorCierre, obtenerCuadre, registrarConteo, solicitarDevolucion } from '@/features/caja/api/caja.api'
import { conteoSchema, cuadreSchema, generarCuadreSchema, solicitarDevolucionSchema, type Cuadre } from '@/features/caja/api/caja.contract'
import {
  cierresPorResolver,
  conteoFormSchema,
  devolucionFormSchema,
  estadoCuadre,
  estadoDevolucion,
  olvidarDevolucion,
  leerConteoGuardado,
  guardarConteo,
  pasoCuadre,
  renglonesHoja,
  textoDiferencia,
} from '@/features/caja/lib/cuadre'
import { useAuthStore } from '@/features/auth'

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

const SOLICITUD = { clave: 'abc', autorizadoPor: 12, monto: 745.25, datos: { idCuadreCaja: 9, idBovedaDestino: 4, desglose: [{ idDenominacion: 1, cantidad: 3 }], observacion: null } }

beforeEach(() => {
  const guardado = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (clave: string) => guardado.get(clave) ?? null,
    setItem: (clave: string, valor: string) => guardado.set(clave, valor),
    removeItem: (clave: string) => guardado.delete(clave),
  })
  vi.mocked(apiClient.post).mockReset()
})

describe('paso del cuadre', () => {
  it('sigue el orden que exige el back y se retoma desde lo que guarda', () => {
    expect(pasoCuadre(null)).toBe('iniciar')
    expect(pasoCuadre(CUADRE)).toBe('contar')
    const contado = { ...CUADRE, saldoFinalFisico: 745.25, diferenciaDinero: -5 }
    expect(pasoCuadre(contado)).toBe('autorizar')
    const autorizado = { ...contado, idAutorizadoPor: 12 }
    expect(pasoCuadre(autorizado)).toBe('devolver')
    expect(pasoCuadre(autorizado, { pendientes: [SOLICITUD], entregada: false })).toBe('devolver')
    expect(pasoCuadre(autorizado, { pendientes: [], entregada: true })).toBe('cerrar')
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
    expect(solicitarDevolucionSchema.safeParse({ idCuadreCaja: 9, idBovedaDestino: 1, autorizadoPor: 2, desglose: [] }).success).toBe(false)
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

  it('se pide y se cancela con la misma clave; sin un 204 la cancelación es incierta', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce(respuesta({ ...SOLICITUD, solicitadoPor: 7, resultado: null, cancelada: false }, 201))
    await expect(solicitarDevolucion(3, DEVOLUCION, 'abc')).resolves.toMatchObject({ clave: 'abc' })
    const cabecera = { headers: { 'Idempotency-Key': 'abc' } }
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/caja/jornadas/3/solicitudes-devolucion', DEVOLUCION, cabecera)

    vi.mocked(apiClient.post).mockResolvedValueOnce(respuesta('', 204))
    await cancelarDevolucion(3, 'abc')
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/caja/jornadas/3/solicitudes-devolucion/cancelacion', undefined, cabecera)
    vi.mocked(apiClient.post).mockResolvedValueOnce(respuesta('<html>', 200))
    await expect(cancelarDevolucion(3, 'abc')).rejects.toMatchObject({ code: 'sin_confirmar' })
  })

  it('una enviada que deja de estar pendiente se da por confirmada, salvo que se cancele', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(respuesta([SOLICITUD]))
    const pendientes = await listarSolicitudesDevolucion(3)
    expect(estadoDevolucion(9, []).entregada).toBe(false)
    expect(estadoDevolucion(9, pendientes)).toEqual({ pendientes: [SOLICITUD], entregada: false })
    expect(estadoDevolucion(9, []).entregada).toBe(true)
    expect(estadoDevolucion(10, []).entregada).toBe(false)
    olvidarDevolucion(9)
    expect(estadoDevolucion(9, []).entregada).toBe(false)
  })

  it('lo guardado con la sesión de una cooperativa no se lee con la de otra', () => {
    const guardado = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (clave: string) => guardado.get(clave) ?? null,
      setItem: (clave: string, valor: string) => void guardado.set(clave, valor),
      removeItem: (clave: string) => void guardado.delete(clave),
    })
    const entrar = (idOrganizacion: string) => useAuthStore.getState().setSession({
      idUsuario: 'user_demo', nombre: 'Cajero', email: 'caja@example.invalid',
      idOrganizacion, roles: ['CAJERO'], permisos: [], idAgencia: '001',
    })
    entrar('org_a')
    guardarConteo(3, { '1': '5' })
    entrar('org_b')
    expect(leerConteoGuardado(3)).toEqual({})
    entrar('org_a')
    expect(leerConteoGuardado(3)).toEqual({ '1': '5' })
    useAuthStore.getState().clearSession(null)
    vi.unstubAllGlobals()
  })

  it('explica los códigos del cuadre y del cierre', () => {
    expect(mensajeErrorCaja(new ApiError('x', 409, 'CUADRE_DESACTUALIZADO'), 'cerrar')).toMatch(/Vuelve a contar/)
    expect(mensajeErrorCaja(new ApiError('x', 409, 'CUSTODIO_NO_HABILITADO'), 'devolver')).toMatch(/elige otro/)
  })
})

describe('el supervisor resuelve el cierre', () => {
  it('confirma la devolución con la clave y los datos de la solicitud, sin campos vacíos', async () => {
    vi.mocked(apiClient.post).mockResolvedValue(respuesta({ idDevolucionCaja: 7, superaLimiteMaximo: true }, 201))
    await expect(confirmarDevolucion(3, SOLICITUD)).resolves.toEqual({ idDevolucionCaja: 7, superaLimiteMaximo: true })
    expect(apiClient.post).toHaveBeenLastCalledWith(
      '/api/v1/caja/jornadas/3/devoluciones',
      { idCuadreCaja: 9, idBovedaDestino: 4, autorizadoPor: 12, desglose: [{ idDenominacion: 1, cantidad: 3 }] },
      { headers: { 'Idempotency-Key': 'abc' } },
    )
  })

  it('autoriza la diferencia con su observación', async () => {
    vi.mocked(apiClient.post).mockResolvedValue(respuesta({ ...CUADRE, idAutorizadoPor: 12 }))
    await autorizarCuadre(3, ' Error de vuelto ')
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/caja/jornadas/3/cuadre/autorizacion', { observaciones: 'Error de vuelto' })
  })

  it('separa las diferencias sin autorizar de las devoluciones sin confirmar', () => {
    const conDiferencia = { ...CUADRE, saldoFinalFisico: 745.25, diferenciaDinero: -5, estadoCuadre: 'FALTANTE' }
    const resultado = cierresPorResolver([
      undefined,
      { idJornada: 1, cuadre: null, devoluciones: [] },
      { idJornada: 2, cuadre: conDiferencia, devoluciones: [] },
      { idJornada: 3, cuadre: { ...conDiferencia, idAutorizadoPor: 12 }, devoluciones: [SOLICITUD] },
    ])
    expect(resultado.diferencias.map((item) => item.idJornada)).toEqual([2])
    expect(resultado.devoluciones).toEqual([{ idJornada: 3, solicitud: SOLICITUD }])
  })

  it('le habla al supervisor y no al cajero', () => {
    expect(mensajeErrorCierre(new ApiError('x', 409, 'CUADRE_DESACTUALIZADO'), 'autorizar diferencias')).toContain('Pide al cajero')
    expect(mensajeErrorCierre(new ApiError('x', 403, 'OTRO'), 'autorizar diferencias')).toBe('Tu rol no tiene permiso para autorizar diferencias.')
  })
})

describe('conteo por denominación (E7-08)', () => {
  const PIEZAS = [{ idDenominacion: 1, cantidad: 3 }]
  const CONTADO = { ...CUADRE, saldoFinalFisico: 60, diferenciaDinero: -690.25, estadoCuadre: 'FALTANTE' }

  beforeEach(() => vi.mocked(apiClient.put).mockReset())

  it('sin inventario por jornada registra el conteo sin borrador', async () => {
    vi.mocked(apiClient.put).mockResolvedValueOnce(respuesta(CONTADO))
    await expect(registrarConteo(3, { saldoFinalFisico: 60 }, PIEZAS)).resolves.toMatchObject({ saldoFinalFisico: 60 })
    expect(apiClient.put).toHaveBeenCalledTimes(1)
  })

  it('si el back pide el desglose, guarda el borrador y vuelve a registrar el conteo', async () => {
    vi.mocked(apiClient.put)
      .mockRejectedValueOnce(new ApiError('x', 422, 'DESGLOSE_REQUERIDO'))
      .mockResolvedValueOnce(respuesta({ desglose: PIEZAS }))
      .mockResolvedValueOnce(respuesta(CONTADO))
    await expect(registrarConteo(3, { saldoFinalFisico: 60 }, PIEZAS)).resolves.toMatchObject({ saldoFinalFisico: 60 })
    expect(vi.mocked(apiClient.put).mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/caja/jornadas/3/cuadre/conteo',
      '/api/v1/caja/jornadas/3/cuadre/conteo/borrador',
      '/api/v1/caja/jornadas/3/cuadre/conteo',
    ])
    expect(apiClient.put).toHaveBeenNthCalledWith(2, '/api/v1/caja/jornadas/3/cuadre/conteo/borrador', { desglose: PIEZAS })
  })

  it('un conteo en cero o un error distinto no se reintenta', async () => {
    vi.mocked(apiClient.put).mockRejectedValueOnce(new ApiError('x', 422, 'DESGLOSE_REQUERIDO'))
    await expect(registrarConteo(3, { saldoFinalFisico: 0 }, [])).rejects.toMatchObject({ code: 'DESGLOSE_REQUERIDO' })
    vi.mocked(apiClient.put).mockRejectedValueOnce(new ApiError('x', 409, 'CUADRE_DESACTUALIZADO'))
    await expect(registrarConteo(3, { saldoFinalFisico: 60 }, PIEZAS)).rejects.toMatchObject({ code: 'CUADRE_DESACTUALIZADO' })
    expect(apiClient.put).toHaveBeenCalledTimes(2)
  })

  it('explica los rechazos del inventario', () => {
    expect(mensajeErrorCaja(new ApiError('x', 409, 'DEVOLUCION_NO_COINCIDE_CON_CONTEO'), 'devolver')).toMatch(/exactamente/)
    expect(mensajeErrorCaja(new ApiError('x', 409, 'PIEZAS_INSUFICIENTES'), 'devolver')).toMatch(/no tiene esos billetes/)
  })
})
