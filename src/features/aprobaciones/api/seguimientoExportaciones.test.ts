import { afterEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import { leerExportacion, recuperarExportaciones, vencimiento } from '@/features/aprobaciones/api/seguimientoExportaciones'

const alcance = { usuario: 'qa', agencia: '001', recurso: 'usuarios' }
const signal = new AbortController().signal
const propia = {
  idSolicitud: 145, codigoTransaccion: 'SEG-EXPORTAR', tipoObjetivo: 'Exportacion', idObjetivo: 'objetivo',
  idAgencia: '001', estado: 'Pendiente', fechaSolicitud: '2026-12-29T13:00:00Z',
  solicitante: { sujeto: 'qa', nombre: null, idInterno: 1 }, resolutor: null, fechaResolucion: null,
  comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
}
const detalle = { ...propia, antes: {}, despues: { recurso: 'usuarios', formato: 'csv', huella: 'omitida' }, eventos: [] }
afterEach(() => { vi.restoreAllMocks() })

it('consulta solo las solicitudes propias de la agencia y no conserva el contenido de la bandeja', async () => {
  const ajenas = [
    { ...propia, idSolicitud: 1, idAgencia: '002' },
    { ...propia, idSolicitud: 2, solicitante: { ...propia.solicitante, sujeto: 'otra' } },
    { ...propia, idSolicitud: 3, codigoTransaccion: 'PAR-EDITAR' },
    { ...propia, idSolicitud: 4, estado: 'Ejecutada', fechaResolucion: '2000-01-01T00:00:00Z' },
  ]
  const base = { total: 5, pageSize: 4, diasResaltar: 12, pendientesParaMi: 0 }
  const get = vi.spyOn(apiClient, 'get')
    .mockResolvedValueOnce({ data: { ...base, page: 1, items: ajenas } })
    .mockResolvedValueOnce({ data: { ...base, page: 2, items: [propia] } })
    .mockResolvedValueOnce({ data: detalle })
  expect(await recuperarExportaciones(alcance, signal)).toEqual([
    { id: 145, recurso: 'usuarios', formato: 'CSV', estado: 'Pendiente', vence: 0 },
  ])
  expect(get).toHaveBeenCalledTimes(3)
  expect(get).toHaveBeenLastCalledWith('/api/v1/aprobaciones/145', { signal })
})

it('no admite que el detalle cambie de agencia o de titular', async () => {
  const get = vi.spyOn(apiClient, 'get')
  for (const cambio of [{ idAgencia: '002' }, { solicitante: { ...propia.solicitante, sujeto: 'otro' } }]) {
    get.mockResolvedValueOnce({ data: { ...detalle, ...cambio } })
    await expect(leerExportacion(145, alcance, signal)).rejects.toMatchObject({ status: 403 })
  }
})

it('cuenta los treinta minutos desde la resolución y falla cerrado sin fecha', () => {
  expect(vencimiento('2026-12-29T08:01:00-05:00')).toBe(Date.parse('2026-12-29T13:31:00Z'))
  expect(vencimiento(null)).toBe(0)
  expect(vencimiento('inválida')).toBe(0)
})
