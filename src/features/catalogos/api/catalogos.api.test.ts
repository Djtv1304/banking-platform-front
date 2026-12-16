import { AxiosHeaders } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import { actualizarRegistroCatalogo, crearRegistroCatalogo, eliminarRegistroCatalogo } from '@/features/catalogos/api/catalogos.api'
import { getActividadesEconomicas, getCanales, getCiudades, getPaises, getProductos } from '@/features/catalogos/api/catalogos.api'

const casos = [
  { nombre: 'países', obtener: getPaises, ruta: '/api/v1/catalogos/paises', datos: [{ codigoPais: 'ECU', codigoNumerico: '218', nombrePais: 'Ecuador' }] },
  { nombre: 'ciudades del país elegido', obtener: () => getCiudades('COL'), ruta: '/api/v1/catalogos/paises/COL/ciudades', datos: [{ idCiudad: 3, codigoPais: 'COL', nombre: 'Bogotá', provincia: 'Cundinamarca' }] },
  { nombre: 'actividades económicas', obtener: getActividadesEconomicas, ruta: '/api/v1/catalogos/actividades-economicas', datos: [{ idActividadEconomica: 1, descripcion: 'Cultivo de cacao', areaActividad: 'Agricultura' }] },
]
const respuesta = (data: unknown) => ({ data, status: 200, statusText: 'OK', headers: {}, config: { headers: new AxiosHeaders() } })

afterEach(() => vi.restoreAllMocks())

/*
 * Respuesta de GET /catalogos/canales tal como la publica el backend (Backend/contract/catalogos.json, `Canal`, y
 * test_catalogos_canales_sql_local.py contra SQL Server): activos por nombre, y SIS sin modo desde ce0df672.
 * En Azure, SIS hacía fallar el contrato y el selector de canales de Límites operativos quedaba vacío.
 */
const CANALES_BACKEND = [
  { idCanal: 2, codigoCanal: 'ATM', nombreCanal: 'Cajero automático', requiereTarjeta: true, requierePin: true, requiereTerminal: true, requiereJornadaCaja: false, modo: 'Presencial' },
  { idCanal: 3, codigoCanal: 'SIS', nombreCanal: 'Procesos internos', requiereTarjeta: false, requierePin: false, requiereTerminal: false, requiereJornadaCaja: false, modo: null },
  { idCanal: 1, codigoCanal: 'VENT', nombreCanal: 'Ventanilla', requiereTarjeta: false, requierePin: false, requiereTerminal: false, requiereJornadaCaja: true, modo: 'Presencial' },
]

describe('catálogo de canales', () => {
  it('acepta la respuesta real del backend, con SIS sin modo, y conserva todos los canales', async () => {
    const llamada = vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta(CANALES_BACKEND))
    await expect(getCanales()).resolves.toEqual(CANALES_BACKEND)
    expect(llamada.mock.calls[0][0]).toBe('/api/v1/catalogos/canales')
  })

  it('sigue rechazando un modo fuera de los tres valores del contrato', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta([{ ...CANALES_BACKEND[0], modo: 'Remoto' }]))
    await expect(getCanales()).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})

describe.each(casos)('catálogo de $nombre', ({ obtener, ruta, datos }) => {
  it('consulta su ruta y valida el contrato JSON', async () => {
    const llamada = vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta(datos))
    await expect(obtener()).resolves.toEqual(datos)
    expect(llamada.mock.calls[0][0]).toBe(ruta)
  })

  it('admite una lista vacía como resultado distinto de un fallo', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta([]))
    await expect(obtener()).resolves.toEqual([])
  })

  it.each([{ datosInvalidos: '<!doctype html><html></html>' }, { datosInvalidos: [{}] }])('rechaza un 200 con contenido inválido: $datosInvalidos', async ({ datosInvalidos }) => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta(datosInvalidos))
    await expect(obtener()).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('propaga un error y permite que una nueva consulta se recupere', async () => {
    const error = new ApiError('Servicio no disponible', 503, 'http_503')
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(error).mockResolvedValueOnce(respuesta(datos))
    await expect(obtener()).rejects.toBe(error)
    await expect(obtener()).resolves.toEqual(datos)
  })
})


it('CAT-07 envia el cliente junto a los filtros para evaluar elegibilidad', async () => {
  const llamada = vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta([]))
  await getProductos('Cuenta', undefined, 42)
  expect(llamada).toHaveBeenCalledWith('/api/v1/catalogos/productos', { params: { tipo: 'Cuenta', idCliente: '42' } })
})

describe('cambios que esperan aprobación (E1-09)', () => {
  const aceptada = { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true }

  it('un 202 devuelve el número de solicitud en alta, edición y baja', async () => {
    const respuesta202 = { data: aceptada, status: 202 } as never
    vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta202)
    vi.spyOn(apiClient, 'patch').mockResolvedValue(respuesta202)
    vi.spyOn(apiClient, 'delete').mockResolvedValue(respuesta202)
    await expect(crearRegistroCatalogo('canales', {})).resolves.toEqual({ idSolicitud: 7 })
    await expect(actualizarRegistroCatalogo('canales', '1', { estado: 'I' })).resolves.toEqual({ idSolicitud: 7 })
    await expect(eliminarRegistroCatalogo('denominaciones', '1')).resolves.toEqual({ idSolicitud: 7 })
  })

  it('un cambio directo no trae solicitud', async () => {
    vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { id: '1', estado: 'I' }, status: 200 } as never)
    await expect(actualizarRegistroCatalogo('seguros', '1', { estado: 'I' })).resolves.toEqual({ idSolicitud: null })
  })
})
