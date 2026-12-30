import { afterEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import * as archivos from '@/shared/lib/descarga'
import { consultarArchivo, descargarCorte } from '@/features/aprobaciones/api/archivoAutorizado'

afterEach(() => { vi.restoreAllMocks() })

const signal = new AbortController().signal
const headers = { 'x-request-id': 'qa-traza-1085' }

it.each([
  [146, 'disponible', '2027-01-01T01:00:00Z'],
  [145, 'disponible', null],
  [145, 'Ejecutada', null],
])('rechaza un estado ambiguo o ajeno para %s %s', async (idSolicitud, estado, venceEn) => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { idSolicitud, estado, venceEn }, status: 200, headers })
  await expect(consultarArchivo(145, signal)).rejects.toMatchObject({ traceId: headers['x-request-id'] })
})

it('conserva los bytes del PDF y envía el ID sin consulta ni cuerpo', async () => {
  const guardar = vi.spyOn(archivos, 'descargarArchivo').mockImplementation(() => {})
  const data = new Blob(['%PDF-SEG-123'])
  const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
    status: 200, headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="../otro.pdf"' }, data,
  })
  await descargarCorte(145, 'PDF', signal)
  expect(post).toHaveBeenCalledExactlyOnceWith('/api/v1/auditoria/eventos/exportacion/145/descarga', undefined, { signal, responseType: 'blob' })
  expect(guardar).toHaveBeenCalledExactlyOnceWith('bitacora-145.pdf', data)
})

it.each([200, 202])('no guarda JSON recibido con HTTP %s', async status => {
  const guardar = vi.spyOn(archivos, 'descargarArchivo').mockImplementation(() => {})
  vi.spyOn(apiClient, 'post').mockResolvedValue({ status, headers: { 'content-type': 'application/json' }, data: new Blob(['{}']) })
  await expect(descargarCorte(145, 'CSV', signal)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  expect(guardar).not.toHaveBeenCalled()
})
