import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

import { ApiError, apiClient } from '@/shared/api'
import { listarGruposLimite, listarLimites, solicitarCambioLimite, solicitarLimite } from '@/features/parametros/api/limites.api'
import type { Limite } from '@/features/parametros/api/limites.contract'
import { admiteCambio, estadoVigencia, etiquetaGrupo, formularioLimiteSchema, limiteAFormulario, mensajeErrorLimite } from '@/features/parametros/lib/limites'

/** E1-11 (#368) · Límites operativos institucionales */
const HOY = '2026-12-15'
const get = vi.mocked(apiClient.get)
const post = vi.mocked(apiClient.post)
const patch = vi.mocked(apiClient.patch)
const aceptada = { idSolicitud: 81, estado: 'Pendiente', requiereAprobacion: true }

const limite: Limite = {
  idLimiteOperacion: 7, codigoTipoTransaccion: 'Retiro', idCanal: 1, grupoId: null, idAgencia: '001',
  montoRequiereAprobacion: 200, montoMaximoOperacion: 300, montoMaximoDiario: 500,
  vigenciaDesde: '2026-12-01', vigenciaHasta: null, estado: 'A',
}
const alta = {
  ...limiteAFormulario(),
  codigoTipoTransaccion: 'Deposito', idCanal: '2', idAgencia: '', montoRequiereAprobacion: '5.000,00', vigenciaDesde: HOY,
}
const errores = (schema: ReturnType<typeof formularioLimiteSchema>, campos: object) =>
  schema.safeParse(campos).error?.issues.map(({ path, message }) => `${String(path[0])}: ${message}`) ?? []

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  patch.mockReset()
})

describe('formulario', () => {
  const nuevo = formularioLimiteSchema(HOY)

  it('envía el máximo diario compartido con el socio opcional', () => {
    const retiro = { ...alta, codigoTipoTransaccion: 'Retiro', idCanal: 'todos', montoMaximoDiario: '200.00' }
    expect(nuevo.parse(retiro)).toMatchObject({
      idCanal: null, grupoId: null, idAgencia: null,
      montoRequiereAprobacion: null, montoMaximoOperacion: null, montoMaximoDiario: '200.00',
    })
    expect(nuevo.parse({ ...retiro, idClienteLimite: '31' })).toMatchObject({ idClienteLimite: 31 })
    expect(nuevo.safeParse({ ...retiro, montoMaximoDiario: '' }).success).toBe(false)
  })

  it('el alta envía el alcance, los montos como texto exacto y sin grupo', () => {
    expect(nuevo.parse(alta)).toEqual({
      codigoTipoTransaccion: 'Deposito', idCanal: 2, grupoId: null, idAgencia: null,
      montoRequiereAprobacion: '5000.00', montoMaximoOperacion: null, montoMaximoDiario: null,
      vigenciaDesde: HOY, vigenciaHasta: null,
    })
  })

  it('el alta envía el grupo elegido de los que publica el backend', () => {
    expect(nuevo.parse({ ...alta, grupoId: '3', idAgencia: '002' })).toMatchObject({ grupoId: 3, idAgencia: '002' })
    expect(errores(nuevo, { ...alta, grupoId: 'x' })).toEqual(['grupoId: Elige un grupo configurado o ninguno.'])
    expect(limiteAFormulario({ ...limite, grupoId: 3 }).grupoId).toBe('3')
  })

  it('pide tipo, canal, al menos un límite y una vigencia desde hoy', () => {
    expect(errores(nuevo, limiteAFormulario())).toEqual([
      'codigoTipoTransaccion: Elige el tipo de transacción.',
      'idCanal: Elige el canal.',
      'montoRequiereAprobacion: Define al menos uno de los tres límites.',
      'vigenciaDesde: Elige desde cuándo rige.',
    ])
    expect(errores(nuevo, { ...alta, vigenciaDesde: '2026-12-14' })).toEqual(['vigenciaDesde: La vigencia no puede empezar antes de hoy.'])
  })

  it('repite las reglas del backend: montos positivos, umbral ≤ máximo y fechas en orden', () => {
    expect(errores(nuevo, { ...alta, montoMaximoDiario: '0' })[0]).toContain('montoMaximoDiario')
    expect(errores(nuevo, { ...alta, montoRequiereAprobacion: '301', montoMaximoOperacion: '300' })).toEqual([
      'montoRequiereAprobacion: El monto que pide aprobación no puede superar el máximo por operación.',
    ])
    expect(errores(nuevo, { ...alta, vigenciaHasta: '2026-12-14' })).toEqual(['vigenciaHasta: La fecha final no puede ser anterior a la inicial.'])
  })

  it('un límite que ya rige se sustituye desde una fecha futura dentro de su vigencia', () => {
    const cambio = formularioLimiteSchema(HOY, { ...limite, vigenciaHasta: '2027-01-31' })
    const base = limiteAFormulario({ ...limite, vigenciaHasta: '2027-01-31' }, HOY)
    expect(base.vigenciaDesde).toBe('')
    expect(errores(cambio, { ...base, vigenciaDesde: HOY })[0]).toContain('desde una fecha futura')
    expect(errores(cambio, { ...base, vigenciaDesde: '2027-02-01' })[0]).toContain('antes de que termine la actual')
    expect(cambio.parse({ ...base, montoMaximoOperacion: '350.00', vigenciaDesde: '2027-01-01' })).toEqual({
      montoRequiereAprobacion: '200.00', montoMaximoOperacion: '350.00', montoMaximoDiario: '500.00',
      vigenciaDesde: '2027-01-01', vigenciaHasta: '2027-01-31',
    })
  })

  it('uno programado se corrige con su propia fecha', () => {
    const programado = { ...limite, vigenciaDesde: '2027-01-10' }
    const base = limiteAFormulario(programado, HOY)
    expect(base.vigenciaDesde).toBe('2027-01-10')
    expect(formularioLimiteSchema(HOY, programado).safeParse(base).success).toBe(true)
  })
})

describe('vigencia', () => {
  it('distingue vigente, programado, finalizado e inactivo', () => {
    expect(estadoVigencia(limite, HOY)).toBe('Vigente')
    expect(estadoVigencia({ ...limite, vigenciaDesde: '2027-01-01' }, HOY)).toBe('Programado')
    expect(estadoVigencia({ ...limite, vigenciaHasta: '2026-12-14' }, HOY)).toBe('Finalizado')
    expect(estadoVigencia({ ...limite, estado: 'I' }, HOY)).toBe('Inactivo')
  })

  it('solo se cambian los activos que no vencieron', () => {
    expect(admiteCambio(limite, HOY)).toBe(true)
    expect(admiteCambio({ ...limite, vigenciaHasta: HOY }, HOY)).toBe(true)
    expect(admiteCambio({ ...limite, vigenciaHasta: '2026-12-14' }, HOY)).toBe(false)
    expect(admiteCambio({ ...limite, estado: 'I' }, HOY)).toBe(false)
  })
})

describe('API', () => {
  it('lee los montos que llegan como texto y consulta por agencia', async () => {
    get.mockResolvedValue({ status: 200, data: [{ ...limite, montoRequiereAprobacion: '200.00', montoMaximoOperacion: '300.00', montoMaximoDiario: null }] })
    const [leido] = await listarLimites('001')
    expect(get).toHaveBeenCalledWith('/api/v1/parametros/limites-operacion', expect.objectContaining({ params: { idAgencia: '001' } }))
    expect(leido).toMatchObject({ montoRequiereAprobacion: 200, montoMaximoOperacion: 300, montoMaximoDiario: null })
  })

  it('consulta los grupos configurados (E111_GRUPOS_WORKOS)', async () => {
    get.mockResolvedValue({ status: 200, data: [{ grupoId: 3, roles: ['CAJERO', 'SUPERVISOR'] }] })
    await expect(listarGruposLimite()).resolves.toEqual([{ grupoId: 3, roles: ['CAJERO', 'SUPERVISOR'] }])
    expect(get).toHaveBeenCalledWith('/api/v1/parametros/limites-operacion/grupos', expect.anything())
    get.mockResolvedValue({ status: 200, data: [{ grupoId: 'A', roles: [] }] })
    await expect(listarGruposLimite()).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('nombra el grupo con sus roles y tolera uno que ya no está configurado', () => {
    const grupos = [{ grupoId: 3, roles: ['CAJERO', 'SUPERVISOR'] }]
    expect(etiquetaGrupo(3, grupos, (r) => r.toLowerCase())).toBe('Grupo 3 · cajero, supervisor')
    expect(etiquetaGrupo(9, grupos, (r) => r)).toBe('Grupo 9')
  })

  it('el alta y el cambio quedan pendientes de aprobación (202)', async () => {
    post.mockResolvedValue({ status: 202, data: aceptada })
    patch.mockResolvedValue({ status: 202, data: aceptada })
    const entrada = formularioLimiteSchema(HOY).parse(alta)
    await expect(solicitarLimite(entrada as Parameters<typeof solicitarLimite>[0])).resolves.toEqual(aceptada)
    expect(post).toHaveBeenCalledWith('/api/v1/parametros/limites-operacion', entrada)
    const parche = { montoRequiereAprobacion: null, montoMaximoOperacion: '350.00', montoMaximoDiario: null, vigenciaDesde: '2027-01-01', vigenciaHasta: null }
    await solicitarCambioLimite(7, parche)
    expect(patch).toHaveBeenCalledWith('/api/v1/parametros/limites-operacion/7', parche)
  })

  it('otra respuesta no confirma la solicitud y pide revisar antes de repetir', async () => {
    post.mockResolvedValue({ status: 201, data: {} })
    const error = await solicitarLimite(formularioLimiteSchema(HOY).parse(alta) as Parameters<typeof solicitarLimite>[0]).catch((e: unknown) => e)
    expect(mensajeErrorLimite(error)).toContain('Consulta Aprobaciones antes de volver a intentarlo')
  })
})

describe('mensajes', () => {
  const mensaje = (code: string, status = 422) => mensajeErrorLimite(new ApiError('x', status, code))

  it('explica los rechazos del backend', () => {
    expect(mensaje('ACCESO_EXCLUSIVO_MATRIZ', 403)).toContain('desde la Matriz')
    expect(mensaje('VIGENCIA_SOLAPADA')).toContain('mismo tipo, canal y alcance')
    expect(mensaje('VIGENCIA_NUEVA_REQUERIDA')).toContain('fecha futura')
    expect(mensaje('LIMITE_MODIFICADO', 409)).toContain('Actualiza la lista')
    expect(mensaje('SOLICITUD_YA_PENDIENTE', 409)).toContain('pendiente de aprobación')
  })

  it('en la consulta un 403 no habla de solicitudes', () => {
    expect(mensajeErrorLimite(new ApiError('x', 403, 'SIN_PERMISO'), true)).toBe('Tu rol no puede consultar los límites operativos.')
  })
})
