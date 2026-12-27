import { AxiosError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import { exportarReporte, listarEjecuciones, listarReportes, obtenerVistaReporte } from '@/features/reportes/api/reportes.api'

describe('reportes.api', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('listarReportes valida el catálogo devuelto por GET /api/v1/reportes', async () => {
    const catalogo = [
      {
        codigo: 'CLI-01',
        nombre: 'Clientes activos',
        modulo: 'Clientes',
        filtros: [
          { nombre: 'desde', etiqueta: 'Desde', tipo: 'fecha', obligatorio: true, opciones: [] },
        ],
        columnas: [
          { clave: 'id', titulo: 'ID', tipo: 'numero', total: false },
        ],
        formatos: ['CSV', 'PDF'],
        rangoMaximoDias: 30,
      },
    ]
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: catalogo })

    const res = await listarReportes()

    expect(getSpy).toHaveBeenCalledWith('/api/v1/reportes', { signal: undefined })
    expect(res).toEqual(catalogo)
  })

  it('listarEjecuciones no envía los filtros vacíos y valida la página', async () => {
    const pagina = {
      items: [{ idEjecucion: 9, codigo: 'TRX-01', usuarioId: 7, idAgencia: null, fechaUtc: '2026-12-10T14:05:00', filtros: '{}', filas: 3, formato: 'CSV', duracionMs: 40, resultado: 'Exitoso', idCorrelacion: 'abc' }],
      total: 1, page: 1, pageSize: 25,
    }
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: pagina })

    const res = await listarEjecuciones({ codigo: 'TRX-01', desde: '', hasta: '2026-12-10', page: 1, pageSize: 25 })

    expect(getSpy).toHaveBeenCalledWith('/api/v1/reportes/ejecuciones', {
      params: { codigo: 'TRX-01', desde: undefined, hasta: '2026-12-10', page: 1, pageSize: 25 },
      signal: undefined,
    })
    expect(res.items[0]).toMatchObject({ idEjecucion: 9, usuarioId: 7, resultado: 'Exitoso' })
  })

  it('obtenerVistaReporte envía los filtros en el body y nunca en la URL', async () => {
    const vista = {
      items: [{ id: 1, saldo: 120.5 }],
      totales: { saldo: 120.5 },
      total: 1,
      page: 1,
      pageSize: 25,
    }
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: vista })

    const filtros = { desde: '2026-01-01', hasta: '2026-01-15', agencia: 1, cedula: '0102030405' }
    const res = await obtenerVistaReporte({ codigo: 'CLI-01', filtros, page: 2, pageSize: 25 })

    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/reportes/CLI-01/vista',
      { filtros, page: 2, pageSize: 25 },
      { signal: undefined },
    )
    const [url, body, config] = postSpy.mock.calls[0]
    expect(url).not.toContain('?')
    expect(url).not.toContain('0102030405')
    expect(body).toEqual({ filtros, page: 2, pageSize: 25 })
    expect(config).not.toHaveProperty('params')
    expect(res).toEqual(vista)
  })

  it('exportarReporte envía filtros en el body, valida headers y descarga el blob', async () => {
    const click = vi.fn()
    const remove = vi.fn()
    const enlace = { href: '', download: '', rel: '', click, remove }
    vi.stubGlobal('document', {
      createElement: vi.fn(() => enlace),
      body: { append: vi.fn() },
    })
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:reporte-1'),
      revokeObjectURL: vi.fn(),
    })

    const blob = new Blob(['a;b\n1;2\n'], { type: 'text/csv;charset=utf-8' })
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      status: 200,
      data: blob,
      headers: {
        'content-disposition': 'attachment; filename="clientes-2026.csv"',
        'content-type': 'text/csv; charset=utf-8',
      },
    })

    const filtros = { desde: '2026-01-01', hasta: '2026-01-10' }
    const res = await exportarReporte({ codigo: 'CLI-01', formato: 'CSV', filtros })

    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/reportes/CLI-01/exportacion',
      { filtros },
      { params: { formato: 'CSV' }, responseType: 'blob', signal: undefined },
    )
    expect(enlace.download).toBe('clientes-2026.csv')
    expect(click).toHaveBeenCalledOnce()
    expect(res).toEqual({ nombre: 'clientes-2026.csv', tipo: 'text/csv' })
  })

  it('exportarReporte rechaza content-disposition o tipo de contenido inválidos antes de guardar', async () => {
    const blob = new Blob(['%PDF'], { type: 'application/pdf' })
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      status: 200,
      data: blob,
      headers: {
        'content-disposition': 'inline; filename="../secreto.pdf"',
        'content-type': 'application/pdf',
      },
    })

    await expect(
      exportarReporte({ codigo: 'CLI-01', formato: 'PDF', filtros: {} }),
    ).rejects.toMatchObject({
      code: 'RESPUESTA_REPORTE_INVALIDA',
    })

    vi.spyOn(apiClient, 'post').mockResolvedValue({
      status: 200,
      data: new Blob(['<html></html>'], { type: 'text/html' }),
      headers: {
        'content-disposition': 'attachment; filename="reporte.pdf"',
        'content-type': 'text/html',
      },
    })

    await expect(
      exportarReporte({ codigo: 'CLI-01', formato: 'PDF', filtros: {} }),
    ).rejects.toMatchObject({
      code: 'RESPUESTA_REPORTE_INVALIDA',
    })
  })

  it('exportarReporte extrae mensaje, código y traceId cuando el error llega como ProblemDetails en un Blob', async () => {
    const problem = JSON.stringify({
      type: 'about:blank',
      title: 'Unprocessable Content',
      status: 422,
      code: 'RANGO_EXCEDIDO',
      detail: 'El rango solicitado supera el máximo permitido.',
      traceId: 'trace-rep-999',
    })
    // Se reemplaza solo el transporte: el interceptor compartido es quien lee el Blob
    const original = apiClient.defaults.adapter
    apiClient.defaults.adapter = (config) => Promise.reject(new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, {
      status: 422, statusText: 'Unprocessable Content', headers: {}, config,
      data: new Blob([problem], { type: 'application/problem+json' }),
    }))

    try {
      await exportarReporte({ codigo: 'CLI-01', formato: 'PDF', filtros: {} })
      expect.unreachable('Debió lanzar ApiError')
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError)
      const apiError = error as ApiError
      expect(apiError.status).toBe(422)
      expect(apiError.code).toBe('RANGO_EXCEDIDO')
      expect(apiError.message).toBe('El rango solicitado supera el máximo permitido.')
      expect(apiError.traceId).toBe('trace-rep-999')
    } finally {
      apiClient.defaults.adapter = original
    }
  })
})
