import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import { controles, politicaSchema, primeraFecha, propuesta, solicitarPolitica } from '@/features/parametros/api/politicas'
import { parametroSchema, valorSchema } from '@/features/parametros/api/parametros.contract'

const inicio = '2099-03-01'
const parametro = parametroSchema.parse({
  clave: 'SEG_INTENTOS_MAX', modulo: 'Seguridad', descripcion: 'Intentos', tipoDato: 'Entero',
  unidad: null, minimo: '1', maximo: '3', puedeEditar: true, valoresPermitidos: null, esSensible: true,
  admiteAgencia: false, estado: 'A', valorActual: null, proximoValor: null, valoresProgramados: [],
  historial: [], agenciaConsultada: null, fechaConsulta: '2026-12-29',
})

describe('SEG-I04.4 · límites de las propuestas de personal', () => {
  afterEach(() => { vi.restoreAllMocks() })
  // REQ PCI-CPL 6.4.b · K-ACC-01 — límite de intentos en el formulario
  // REQ PCI-CPL 6.4.c · K-ACC-02 — duración mínima del bloqueo
  // REQ PCI-CPL 6.4.a · K-ACC-70 — días sin uso
  // REQ PCI-CPL 6.3.a · K-ACC-33 — minutos sin actividad
  it.each([[0, 1, 3], [1, 30, 32767], [2, 1, 90], [3, 5, 15]])('valida extremos y enteros del control %i', (i, min, max) => {
    const c = controles[i]
    for (const v of [min, max]) expect(propuesta(c, String(v), inicio, inicio).success).toBe(true)
    for (const v of [min - 1, max + 1, min + 0.5, '', '1e1']) {
      expect(propuesta(c, String(v), inicio, inicio).success).toBe(false)
    }
    expect(propuesta(c, String(min), '2099-02-28', inicio).success).toBe(false)
  })

  it('no inventa la política ausente ni acepta límites fuera de contrato', () => {
    const vigente = { intentos: 3, minutosBloqueo: 30, diasSinUso: 90, minutosInactividad: 15 }
    expect(politicaSchema.parse(vigente)).toEqual(vigente)
    expect(politicaSchema.safeParse({}).success).toBe(false)
    expect(politicaSchema.safeParse({ ...vigente, intentos: 4 }).success).toBe(false)
  })

  it('respeta el último inicio aprobado y la fecha de la entidad', () => {
    const valor = valorSchema.parse({ idParametroValor: 3, idAgencia: null, valor: '4',
      vigenciaDesde: '2099-02-28', vigenciaHasta: null, estado: 'A', creadoPor: null,
      responsable: 'QA', fechaCreacion: '2026-12-29' })
    expect(primeraFecha({ ...parametro, valoresProgramados: [valor] }, '2099-01-01')).toBe(inicio)
    expect(primeraFecha({ ...parametro, valorActual: valor }, '2099-04-01')).toBe('2099-04-01')
  })

  it('exige permiso de edición y alcance institucional antes de proponer', async () => {
    const post = vi.spyOn(apiClient, 'post')
    for (const cambio of [{ puedeEditar: false }, { estado: 'I' as const }, { agenciaConsultada: '001' }, { clave: 'OTRA' }]) {
      await expect(solicitarPolitica({ ...parametro, ...cambio }, '2', inicio)).rejects.toThrow()
    }
    expect(post).not.toHaveBeenCalled()
  })

  it.each(controles)('acepta solo 202 pendiente y omite entidad y agencia para $clave', async c => {
    const data = { idSolicitud: 17, requiereAprobacion: true, estado: 'Pendiente' }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ status: 201, data })
      .mockResolvedValueOnce({ status: 202, data: { ...data, requiereAprobacion: false } })
      .mockResolvedValueOnce({ status: 202, data })
    const enviar = () => solicitarPolitica({ ...parametro, clave: c.clave }, String(c.min), inicio)
    await expect(enviar()).rejects.toThrow()
    await expect(enviar()).rejects.toThrow()
    expect(await enviar()).toBe(17)
    expect(post).toHaveBeenLastCalledWith('/api/v1/parametros/' + c.clave + '/valores', { valor: String(c.min), vigenciaDesde: inicio })
  })
})
