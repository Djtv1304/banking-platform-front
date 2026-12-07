import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { apiClient } from '@/shared/api'
import { hasAnyRole } from '@/features/auth'
import {
  actualizarReglaAlerta,
  listarAlertas,
  listarReglasAlerta,
  obtenerAlerta,
  revisarAlerta,
} from '@/features/auditoria/api/alertas.api'
import {
  ALERTAS_ROLES,
  actualizarReglaSchema,
  detalleAlertaSchema,
  esquemaNotaRevision,
  paginaAlertasSchema,
  reglaAceptadaSchema,
  reglasAlertaSchema,
} from '@/features/auditoria/api/alertas.contract'
import { puedeGestionarAlertas, puedeRevisarAlerta } from '@/features/auditoria/lib/alertas'

const ALERTA_BASE = {
  idAlerta: 15,
  codigoRegla: 'LOGIN_FALLIDO',
  nombreRegla: 'Intentos fallidos de acceso',
  valorGrupo: '192.168.1.50',
  inicioVentanaUtc: '2026-12-03T10:00:00Z',
  finVentanaUtc: '2026-12-03T10:15:00Z',
  primerEventoId: 1001,
  ultimoEventoId: 1008,
  cantidadEventos: 8,
  estado: 'Nueva' as const,
  revisadaPor: null,
  nombreRevisor: null,
  notaRevision: null,
  fechaCreacionUtc: '2026-12-03T10:15:05Z',
  fechaRevisionUtc: null,
}

const EVENTO_BASE = {
  id: 1001,
  idEvento: 'evt-1001',
  codigoEvento: 'SEG_LOGIN_FALLIDO',
  modulo: 'Seguridad',
  severidad: 'Seguridad' as const,
  fechaHoraUtc: '2026-12-03T10:01:00Z',
  fechaHoraLocal: '2026-12-03T05:01:00-05:00',
  usuario: 42,
  nombreUsuario: 'jperez',
  agencia: '001',
  canal: 'Web',
  origen: '192.168.1.50',
  resultado: 'Fallido',
  tipoObjetivo: 'Usuario',
  idObjetivo: '42',
  correlacion: 'corr-1',
  descripcion: 'Credenciales inválidas',
  formatoAnterior: false,
}

const REGLA_BASE = {
  codigo: 'LOGIN_FALLIDO',
  nombre: 'Intentos fallidos de acceso',
  descripcion: 'Detecta ráfagas de inicios de sesión fallidos',
  codigoEvento: 'SEG_LOGIN_FALLIDO',
  filtroResultado: 'Fallido',
  filtroTexto: null,
  cantidadMinima: 5,
  ventanaMinutos: 15,
  agruparPor: 'IP' as const,
  estado: 'A' as const,
  fechaActualizacionUtc: '2026-12-01T12:00:00Z',
}

describe('E8-09 · contrato API de Alertas de seguridad', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('valida la respuesta paginada de alertas, el detalle con eventos y las reglas', () => {
    const pagina = paginaAlertasSchema.parse({
      items: [
        ALERTA_BASE,
        {
          ...ALERTA_BASE,
          idAlerta: 14,
          nombreRegla: null,
          estado: 'Revisada',
          revisadaPor: 1,
          nombreRevisor: 'Admin Principal',
          notaRevision: 'Falso positivo por prueba controlada',
          fechaRevisionUtc: '2026-12-03T11:00:00Z',
        },
      ],
      total: 2,
      nuevas: 1,
      page: 1,
      pageSize: 15,
    })
    expect(pagina.items).toHaveLength(2)
    expect(pagina.nuevas).toBe(1)

    const detalle = detalleAlertaSchema.parse({
      ...ALERTA_BASE,
      eventos: [EVENTO_BASE],
    })
    expect(detalle.eventos).toHaveLength(1)

    const reglas = reglasAlertaSchema.parse([REGLA_BASE])
    expect(reglas).toHaveLength(1)

    const aceptada = reglaAceptadaSchema.parse({ idSolicitud: 99 })
    expect(aceptada.idSolicitud).toBe(99)
  })

  it('envía parámetros y cuerpo correctos sin exponer valorGrupo ni nota en URLs', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { items: [ALERTA_BASE], total: 1, nuevas: 1, page: 1, pageSize: 15 },
    })
    await listarAlertas({ estado: 'Nueva', page: 1, pageSize: 15 })
    expect(getSpy).toHaveBeenCalledWith('/api/v1/auditoria/alertas', {
      params: { estado: 'Nueva', page: 1, pageSize: 15 },
    })

    getSpy.mockResolvedValueOnce({
      data: { ...ALERTA_BASE, eventos: [EVENTO_BASE] },
    })
    await obtenerAlerta(15)
    expect(getSpy).toHaveBeenCalledWith('/api/v1/auditoria/alertas/15')

    getSpy.mockResolvedValueOnce({ data: [REGLA_BASE] })
    await listarReglasAlerta()
    expect(getSpy).toHaveBeenCalledWith('/api/v1/auditoria/reglas-alerta')

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: {} })
    await revisarAlerta(15, '  Verificado con soporte  ')
    expect(postSpy).toHaveBeenCalledWith('/api/v1/auditoria/alertas/15/revision', {
      nota: 'Verificado con soporte',
    })
    expect(postSpy.mock.calls[0]?.[2]).toBeUndefined()
  })

  it('acepta 202 { idSolicitud } al actualizar regla y rechaza otros códigos de estado', async () => {
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({
      status: 202,
      data: { idSolicitud: 123 },
    })
    const res = await actualizarReglaAlerta('LOGIN_FALLIDO', {
      cantidadMinima: 10,
      ventanaMinutos: 30,
      agruparPor: 'Usuario',
      estado: 'A',
    })
    expect(res).toEqual({ idSolicitud: 123 })
    expect(putSpy).toHaveBeenCalledWith('/api/v1/auditoria/reglas-alerta/LOGIN_FALLIDO', {
      cantidadMinima: 10,
      ventanaMinutos: 30,
      agruparPor: 'Usuario',
      estado: 'A',
    })

    putSpy.mockResolvedValueOnce({ status: 200, data: { idSolicitud: 123 } })
    await expect(
      actualizarReglaAlerta('LOGIN_FALLIDO', {
        cantidadMinima: 10,
        ventanaMinutos: 30,
        agruparPor: 'Usuario',
        estado: 'A',
      }),
    ).rejects.toThrow()
  })
})

describe('E8-09 · visibilidad y acciones por rol', () => {
  it('permite acceder únicamente al rol ADMIN', () => {
    expect(hasAnyRole(['ADMIN'], ALERTAS_ROLES)).toBe(true)
    expect(puedeGestionarAlertas(['ADMIN'])).toBe(true)
    for (const rol of ['AUDITOR', 'SUPERVISOR', 'CONTADOR', 'CAJERO', 'ASESOR']) {
      expect(hasAnyRole([rol], ALERTAS_ROLES)).toBe(false)
      expect(puedeGestionarAlertas([rol])).toBe(false)
    }
  })

  it('habilita revisar solo para ADMIN y alertas en estado Nueva', () => {
    expect(puedeRevisarAlerta(['ADMIN'], { estado: 'Nueva' })).toBe(true)
    expect(puedeRevisarAlerta(['ADMIN'], { estado: 'Revisada' })).toBe(false)
    expect(puedeRevisarAlerta(['AUDITOR'], { estado: 'Nueva' })).toBe(false)
  })
})

describe('E8-09 · validación de nota (1..500) y regla de alerta', () => {
  it('valida nota de revisión entre 1 y 500 caracteres recortando espacios', () => {
    expect(esquemaNotaRevision.safeParse({ nota: '' }).success).toBe(false)
    expect(esquemaNotaRevision.safeParse({ nota: '   ' }).success).toBe(false)
    expect(esquemaNotaRevision.safeParse({ nota: 'x'.repeat(501) }).success).toBe(false)

    const valida = esquemaNotaRevision.safeParse({ nota: '  a  ' })
    expect(valida.success).toBe(true)
    if (valida.success) expect(valida.data.nota).toBe('a')
    expect(esquemaNotaRevision.safeParse({ nota: 'x'.repeat(500) }).success).toBe(true)
  })

  it('valida los rangos y enumeraciones de edición de regla', () => {
    expect(
      actualizarReglaSchema.safeParse({
        cantidadMinima: 1,
        ventanaMinutos: 43_200,
        agruparPor: 'Ninguno',
        estado: 'I',
      }).success,
    ).toBe(true)

    expect(
      actualizarReglaSchema.safeParse({
        cantidadMinima: 0,
        ventanaMinutos: 15,
        agruparPor: 'IP',
        estado: 'A',
      }).success,
    ).toBe(false)

    expect(
      actualizarReglaSchema.safeParse({
        cantidadMinima: 100_001,
        ventanaMinutos: 15,
        agruparPor: 'IP',
        estado: 'A',
      }).success,
    ).toBe(false)

    expect(
      actualizarReglaSchema.safeParse({
        cantidadMinima: 5,
        ventanaMinutos: 0,
        agruparPor: 'IP',
        estado: 'A',
      }).success,
    ).toBe(false)

    expect(
      actualizarReglaSchema.safeParse({
        cantidadMinima: 5,
        ventanaMinutos: 43_201,
        agruparPor: 'IP',
        estado: 'A',
      }).success,
    ).toBe(false)

    expect(
      actualizarReglaSchema.safeParse({
        cantidadMinima: 5,
        ventanaMinutos: 15,
        agruparPor: 'Otro',
        estado: 'A',
      }).success,
    ).toBe(false)
  })
})
