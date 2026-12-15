import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn(), postForm: vi.fn() },
}))

import { ApiError, apiClient } from '@/shared/api'
import {
  cancelarOrden,
  consultarIntencion,
  crearOrden,
  descargarArchivoLote,
  generarLote,
  listarOrdenes,
  listarRecibidas,
  nombreDeDisposicion,
  obtenerOrden,
  recibirArchivo,
  registrarResultado,
} from '@/features/interbancarias/api/interbancarias.api'
import { altaOrdenSchema, devolverTransitoSchema, recibidaIndividualSchema, resultadoOrdenSchema } from '@/features/interbancarias/api/interbancarias.contract'

const get = vi.mocked(apiClient.get)
const post = vi.mocked(apiClient.post)
const postForm = vi.mocked(apiClient.postForm)

const ALTA = {
  idCuentaOrigen: 501,
  idInstitucion: 3,
  cuentaDestino: '2200112233',
  tipoCuentaDestino: 'AHORRO',
  documentoBeneficiario: { tipoDocumento: 'CED', numero: '1710034065' },
  nombreBeneficiario: 'Beneficiaria de prueba',
  concepto: 'Pago de servicios',
  monto: '1250.50',
}

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  postForm.mockReset()
})

describe('E7-14 · órdenes enviadas', () => {
  it('el alta envía la clave de idempotencia y trata el 202 como intención aceptada', async () => {
    post.mockResolvedValue({ status: 202, data: { idIntencion: '8d3f1c2a-5b6e-4f70-9a81-2b3c4d5e6f70', estado: 'AutorizacionMonetaria', idSolicitud: 91 } })
    const respuesta = await crearOrden(altaOrdenSchema.parse(ALTA), 'tib-clave-1')
    expect(post).toHaveBeenCalledWith('/api/v1/interbancarias/ordenes', ALTA, { headers: { 'Idempotency-Key': 'tib-clave-1' } })
    expect(respuesta).toMatchObject({ estado: 'AutorizacionMonetaria', idSolicitud: 91 })
    expect(respuesta.idOrden).toBeUndefined()
  })

  it('una respuesta que no cumple el contrato no se presenta como éxito', async () => {
    post.mockResolvedValue({ status: 202, data: { estado: 'Aplicada' } })
    await expect(crearOrden(altaOrdenSchema.parse(ALTA), 'k')).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('consulta la intención, el cursor y el detalle con los montos como texto decimal', async () => {
    get.mockResolvedValueOnce({ status: 200, data: { idIntencion: '8d3f1c2a-5b6e-4f70-9a81-2b3c4d5e6f70', estado: 'OrdenCreada', idOrden: 15, idSolicitud: 92, estadoTrabajo: 'Pendiente' } })
    await expect(consultarIntencion('8d3f1c2a-5b6e-4f70-9a81-2b3c4d5e6f70')).resolves.toMatchObject({ idOrden: 15 })

    get.mockResolvedValueOnce({ status: 200, data: [{ idOrden: 15, estado: 'Creada', idAgencia: '001', idInstitucion: 3, principal: '1250.50', fechaUtc: '2026-12-14T15:00:00', idTransaccion: 77 }] })
    const filas = await listarOrdenes(14)
    expect(get).toHaveBeenLastCalledWith('/api/v1/interbancarias/ordenes', { params: { desdeId: '14' }, signal: undefined })
    expect(filas[0].principal).toBe('1250.50')

    get.mockResolvedValueOnce({ status: 200, data: { idOrden: 15, estado: 'Enviada', idAgencia: '001', idInstitucion: 3, principal: 10, fechaUtc: '2026-12-14T15:00:00', idTransaccion: 77, idLote: 4, historial: [] } })
    await expect(obtenerOrden(15)).resolves.toMatchObject({ principal: '10.00', idLote: 4 })
  })

  it('la cancelación no lleva cuerpo ni clave; el lote envía el corte con zona horaria', async () => {
    post.mockResolvedValueOnce({ status: 202, data: { idOrden: 15, idTrabajo: 8 } })
    await cancelarOrden(15)
    expect(post).toHaveBeenLastCalledWith('/api/v1/interbancarias/ordenes/15/cancelacion', undefined, undefined)

    post.mockResolvedValueOnce({ status: 200, data: { idLote: 4, idAgencia: '001', corte: '2026-12-14T20:00:00Z', versionFormato: 'TIB-SIM-1', cantidad: 2, montoTotal: '20.00', sha256: 'a'.repeat(64) } })
    await generarLote('2026-12-14T15:00:00-05:00', 'tib-lote')
    expect(post).toHaveBeenLastCalledWith('/api/v1/interbancarias/lotes', { corte: '2026-12-14T15:00:00-05:00' }, { headers: { 'Idempotency-Key': 'tib-lote' } })
  })

  it('el resultado exige referencia al confirmar y motivo al rechazar', async () => {
    expect(resultadoOrdenSchema.safeParse({ resultado: 'Confirmada', referencia: '' }).success).toBe(false)
    expect(resultadoOrdenSchema.safeParse({ resultado: 'Rechazada', motivo: 'R01' }).success).toBe(true)
    post.mockResolvedValue({ status: 202, data: { idOrden: 15, estado: 'Pendiente' } })
    await registrarResultado(15, { resultado: 'Confirmada', referencia: 'RED-001' }, 'tib-r')
    expect(post).toHaveBeenCalledWith('/api/v1/interbancarias/ordenes/15/resultado', { resultado: 'Confirmada', referencia: 'RED-001' }, { headers: { 'Idempotency-Key': 'tib-r' } })
  })

  it('descarga los bytes del servidor con su nombre y SHA-256 declarados', async () => {
    const bytes = new TextEncoder().encode('id,monto\n1,10.00\n')
    get.mockResolvedValue({ status: 200, data: new Blob([bytes]), headers: { 'content-disposition': 'attachment; filename="tib-sim-1-4.csv"', 'x-content-sha256': 'A'.repeat(64) } })
    const archivo = await descargarArchivoLote(4)
    expect(get).toHaveBeenCalledWith('/api/v1/interbancarias/lotes/4/archivo', { responseType: 'blob' })
    expect(archivo.nombre).toBe('tib-sim-1-4.csv')
    expect(archivo.sha256).toBe('a'.repeat(64))
    expect(new Uint8Array(archivo.bytes)).toEqual(bytes)
  })

  it('un nombre de archivo con rutas o caracteres raros se sustituye', () => {
    expect(nombreDeDisposicion('attachment; filename="../../x.csv"', 9)).toBe('tib-sim-1-9.csv')
    expect(nombreDeDisposicion(undefined, 9)).toBe('tib-sim-1-9.csv')
  })
})

describe('E7-15 · recibidas', () => {
  it('el CSV viaja en multipart, campo archivo, tipo text/csv y con clave', async () => {
    postForm.mockResolvedValue({ status: 202, data: { idLote: 30, estado: 'Pendiente', cantidad: 2, montoTotal: '15.00', sha256: 'b'.repeat(64), versionFormato: 'TIB-E-1', idSolicitud: 120 } })
    const archivo = new File(['cuenta_destino,monto,ordenante,referencia\n'], 'recibidas.csv', { type: 'application/vnd.ms-excel' })
    const lote = await recibirArchivo(archivo, 'tib-csv')
    const [url, formulario, opciones] = postForm.mock.calls[0]
    expect(url).toBe('/api/v1/interbancarias/recibidas/lotes')
    expect(opciones).toEqual({ headers: { 'Idempotency-Key': 'tib-csv' } })
    const parte = (formulario as FormData).get('archivo') as File
    expect(parte.name).toBe('recibidas.csv')
    expect(parte.type).toBe('text/csv')
    expect(lote).toMatchObject({ idLote: 30, idSolicitud: 120 })
  })

  it('las partidas usan filtros del servidor y cursor', async () => {
    get.mockResolvedValue({ status: 200, data: [] })
    await listarRecibidas(200, { idLote: 30, estado: 'EnTransito' })
    expect(get).toHaveBeenCalledWith('/api/v1/interbancarias/recibidas', { params: { desdeId: '200', idLote: '30', estado: 'EnTransito' }, signal: undefined })
  })

  it('valida la recepción individual y la devolución con las reglas del contrato', () => {
    expect(recibidaIndividualSchema.safeParse({ cuentaDestino: '1234', monto: '1.00', ordenante: 'X', referencia: 'R1' }).success).toBe(false)
    expect(recibidaIndividualSchema.safeParse({ cuentaDestino: '12345', monto: '0.00', ordenante: 'X', referencia: 'R1' }).success).toBe(false)
    expect(recibidaIndividualSchema.safeParse({ cuentaDestino: '12345', monto: '1.00', ordenante: 'X', referencia: 'R 1' }).success).toBe(false)
    expect(recibidaIndividualSchema.safeParse({ cuentaDestino: '12345', monto: '1.00', ordenante: 'X', referencia: 'R-1' }).success).toBe(true)
    expect(devolverTransitoSchema.safeParse({ motivo: 'con\u0007control', referencia: 'D1' }).success).toBe(false)
    expect(devolverTransitoSchema.safeParse({ motivo: 'x'.repeat(251), referencia: 'D1' }).success).toBe(false)
  })

  it('los errores de la API se propagan tal cual para decidir el reintento', async () => {
    post.mockRejectedValue(new ApiError('La funcion no esta disponible.', 404, 'FUNCION_NO_DISPONIBLE'))
    await expect(crearOrden(altaOrdenSchema.parse(ALTA), 'k')).rejects.toMatchObject({ code: 'FUNCION_NO_DISPONIBLE' })
  })
})
