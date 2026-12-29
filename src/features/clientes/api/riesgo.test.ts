import { AxiosHeaders } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiClient } from '@/shared/api'
import {
  accesoRiesgo,
  consultarEstadoEvaluacion,
  fechaRiesgoVisible,
  formatearFechaVigencia,
  listarRiesgos,
  listarTiposAntecedente,
  registrarEvaluacion,
  riesgoCreateSchema,
  solicitarReevaluacion,
  validezEvaluacion,
} from '@/features/clientes/api/riesgo'

const entrada = { esPEP: false, antecedentes: [] as number[], observaciones: 'Revisión ficticia' }
const evaluacion = { nivelRiesgoLAFT: 'Bajo' as const, esPEP: false, resultadoEvaluacion: 'Aprobado' as const, tieneAntecedentes: false, idTipoAntecedente: null, antecedentes: [] as number[], observaciones: 'Revisión ficticia', idEvaluacion: 1, idCliente: 1043, fechaEvaluacion: '2026-11-11T12:00:00Z', evaluador: 1, esVigente: true, vigenteHasta: '2027-11-11', idSolicitud: null }
const respuesta = (data: unknown, status = 200) => ({ data, status, statusText: 'OK', headers: {}, config: { headers: new AxiosHeaders() } })
afterEach(() => vi.restoreAllMocks())

describe('C-08 contrato y permisos', () => {
  it('muestra Ecuador para fechas con zona y conserva el significado de fechas sin zona', () => {
    expect(fechaRiesgoVisible('2026-11-12T00:30:00Z')).toContain('11 nov 2026')
    expect(fechaRiesgoVisible('2026-11-12T00:30:00Z', 'en')).toContain('Nov 11, 2026')
    expect(fechaRiesgoVisible('2026-11-11T12:00:00')).toContain('sin zona informada')
    expect(fechaRiesgoVisible('2026-11-11T12:00:00', 'en')).toBe('2026-11-11 12:00:00 (time zone not provided)')
  })
  it.each(['ASESOR', 'SUPERVISOR', 'ADMIN'])('%s consulta; registra solo con clientes:riesgo', (rol) => {
    expect(accesoRiesgo([rol])).toEqual({ registro: false, historial: true })
    expect(accesoRiesgo([rol], ['clientesRiesgo'])).toEqual({ registro: true, historial: true })
  })
  it('AUDITOR solo consulta, CAJERO y perfiles desconocidos carecen de acceso', () => {
    expect(accesoRiesgo([' auditor '])).toEqual({ registro: false, historial: true })
    expect(accesoRiesgo(['CAJERO'])).toEqual({ registro: false, historial: false })
    expect(accesoRiesgo([])).toEqual({ registro: false, historial: false })
  })
  it('E5-06: declara varios antecedentes sin repetir y nunca envía nivel ni resultado', () => {
    expect(riesgoCreateSchema.safeParse({ ...entrada, antecedentes: [2, 5, 9] }).success).toBe(true)
    expect(riesgoCreateSchema.safeParse({ ...entrada, antecedentes: [2, 2] }).success).toBe(false)
    expect(riesgoCreateSchema.safeParse({ ...entrada, antecedentes: [0] }).success).toBe(false)
    const enviado = riesgoCreateSchema.parse({ ...entrada, nivelRiesgoLAFT: 'Bajo', resultadoEvaluacion: 'Aprobado' })
    expect(enviado).toEqual(entrada)
  })
  it('exige declarar si es PEP y limita observaciones al contrato', () => {
    expect(riesgoCreateSchema.safeParse({ antecedentes: [], observaciones: null }).success).toBe(false)
    expect(riesgoCreateSchema.safeParse({ ...entrada, observaciones: 'a'.repeat(251) }).success).toBe(false)
    expect(riesgoCreateSchema.parse({ ...entrada, observaciones: '  Sustento  ' }).observaciones).toBe('Sustento')
  })
  it('calcula la validez de la evaluación según la fecha de vigencia', () => {
    const ref = new Date('2026-11-25T12:00:00Z')
    expect(validezEvaluacion('2027-11-25', ref)).toBe('Vigente hasta 25/11/2027')
    expect(validezEvaluacion('2026-11-20', ref)).toBe('Vencida')
    expect(validezEvaluacion(null, ref)).toBeNull()
    expect(validezEvaluacion(undefined, ref)).toBeNull()
    expect(formatearFechaVigencia('2027-11-25')).toBe('25/11/2027')
    expect(formatearFechaVigencia('2027-11-25', 'en')).toBe('11/25/2027')
    expect(formatearFechaVigencia(null)).toBe('—')
    expect(formatearFechaVigencia(undefined)).toBe('—')
  })
})

describe('C-08 transporte', () => {
  it('consulta el historial con cancelación y conserva vigencia, evaluador y solicitud', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta([evaluacion]))
    const signal = new AbortController().signal
    expect(await listarRiesgos(1043, signal)).toEqual([evaluacion])
    expect(get).toHaveBeenCalledWith('/api/v1/clientes/1043/evaluaciones-riesgo', { signal })
  })
  it('admite historial vacío y rechaza HTML o datos de otro cliente', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce(respuesta([])).mockResolvedValueOnce(respuesta('<html>SPA</html>')).mockResolvedValueOnce(respuesta([{ ...evaluacion, idCliente: 999 }]))
    await expect(listarRiesgos(1043)).resolves.toEqual([])
    await expect(listarRiesgos(1043)).rejects.toMatchObject({ code: 'respuesta_invalida' })
    await expect(listarRiesgos(1043)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
  it('envía únicamente campos de evaluación y usa estadoCliente del servidor en 201', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta({ ...evaluacion, estadoCliente: 'Bloqueado' }, 201))
    const res = await registrarEvaluacion(1043, { ...entrada, evaluador: 999 } as typeof entrada)
    expect(res).toEqual({
      tipo: 'registrada',
      evaluacion: { ...evaluacion, estadoCliente: 'Bloqueado' },
    })
    expect(post).toHaveBeenCalledWith('/api/v1/clientes/1043/evaluaciones-riesgo', entrada)
  })
  it('procesa respuesta 202 que requiere aprobación con solicitud', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta({ idSolicitud: 402, estado: 'Pendiente', requiereAprobacion: true }, 202))
    const res = await registrarEvaluacion(1043, { ...entrada, esPEP: true })
    expect(res).toEqual({ tipo: 'solicitud', idSolicitud: 402 })
    expect(post).toHaveBeenCalledWith('/api/v1/clientes/1043/evaluaciones-riesgo', { ...entrada, esPEP: true })
  })
  it('rechaza respuesta 202 mal formada con respuesta_invalida', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta({ idSolicitud: 'invalido' }, 202))
    await expect(registrarEvaluacion(1043, entrada)).rejects.toMatchObject({
      code: 'respuesta_invalida',
      status: 202,
      message: 'No pudimos leer la respuesta del servidor.',
    })
  })
  it('propaga error 409 EVALUACION_PENDIENTE tal cual para mostrar su mensaje', async () => {
    const error409 = new ApiError('Ya existe una evaluación de riesgo pendiente de aprobación para este cliente.', 409, 'EVALUACION_PENDIENTE')
    vi.spyOn(apiClient, 'post').mockRejectedValue(error409)
    await expect(registrarEvaluacion(1043, entrada)).rejects.toMatchObject({
      code: 'EVALUACION_PENDIENTE',
      status: 409,
      message: 'Ya existe una evaluación de riesgo pendiente de aprobación para este cliente.',
    })
  })
  it('rechaza éxito ambiguo y propaga los errores sin repetir POST', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce(respuesta({ ...evaluacion, estadoCliente: 'Activo' }, 200)).mockRejectedValueOnce(new Error('Fallo'))
    await expect(registrarEvaluacion(1043, entrada)).rejects.toMatchObject({ code: 'respuesta_invalida' })
    await expect(registrarEvaluacion(1043, entrada)).rejects.toThrow('Fallo')
    expect(post).toHaveBeenCalledTimes(2)
  })
  it('E5-06: consulta si puede evaluar y pide la reevaluación con motivo', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta({ puedeEvaluar: false, motivo: 'REQUIERE_REEVALUACION' }))
    expect(await consultarEstadoEvaluacion(1043)).toEqual({ puedeEvaluar: false, motivo: 'REQUIERE_REEVALUACION' })
    expect(get).toHaveBeenCalledWith('/api/v1/clientes/1043/evaluaciones-riesgo/estado', { signal: undefined })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta({ idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true }, 202))
    expect(await solicitarReevaluacion(1043, '  Nueva información del cliente  ')).toBe(77)
    expect(post).toHaveBeenCalledWith('/api/v1/clientes/1043/evaluaciones-riesgo/reevaluaciones', { motivo: 'Nueva información del cliente' })
    await expect(solicitarReevaluacion(1043, 'corto')).rejects.toBeDefined()
  })
  it('lee CAT-04 y conserva la advertencia de vinculación', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta([{ idTipoAntecedente: 2, nombre: 'Prueba', categoria: 'Critico', puedeImpedirVinculacion: true }]))
    expect((await listarTiposAntecedente())[0].puedeImpedirVinculacion).toBe(true)
  })
  it('solo pide antecedentes retirados desde una vista histórica', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta([]))
    const signal = new AbortController().signal
    await listarTiposAntecedente(signal)
    await listarTiposAntecedente(signal, true)
    expect(get).toHaveBeenNthCalledWith(1, '/api/v1/catalogos/tipos-antecedente', { signal })
    expect(get).toHaveBeenNthCalledWith(2, '/api/v1/catalogos/tipos-antecedente', { signal, params: { incluirHistoricos: true } })
  })
})
