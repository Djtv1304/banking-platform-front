import { afterEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import { accionEjecutada, enCurso, objetivoAlta, solicitudesPropias } from '@/features/usuarios/api/seguimientoDirectorio'

const signal = new AbortController().signal
const base = {
  idSolicitud: 91, codigoTransaccion: 'SEG-DIRECTORIO', tipoObjetivo: 'Directorio', idObjetivo: '32',
  estado: 'Ejecutada' as const, fechaSolicitud: '2026-12-20T17:00:00Z', idAgencia: null,
  solicitante: { sujeto: 'operador', nombre: null, idInterno: 25 },
  resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
  puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
}

afterEach(() => { vi.restoreAllMocks() })

it('pagina la bandeja propia y descarta otros solicitantes, operaciones, agencias y datos personales', async () => {
  const primera = [base, { ...base, idSolicitud: 92, solicitante: { ...base.solicitante, sujeto: 'otro' } },
    { ...base, idSolicitud: 93, codigoTransaccion: 'PAR-EDITAR' }, { ...base, idSolicitud: 94, idAgencia: '002' }]
  const pagina = { pageSize: 4, total: 6, pendientesParaMi: 0, diasResaltar: 12 }
  const get = vi.spyOn(apiClient, 'get')
    .mockResolvedValueOnce({ data: { ...pagina, page: 1, items: primera } })
    .mockResolvedValueOnce({ data: { ...pagina, page: 2, items: [base, { ...base, idSolicitud: 95, estado: 'Rechazada' }] } })
  expect(await solicitudesPropias('operador', signal)).toEqual([
    { idSolicitud: 95, estado: 'Rechazada', idObjetivo: '32' },
    { idSolicitud: 91, estado: 'Ejecutada', idObjetivo: '32' },
  ])
  expect(get).toHaveBeenLastCalledWith('/api/v1/aprobaciones', expect.objectContaining({ params: expect.objectContaining({ bandeja: 'mias', page: 2 }) }))
})

it.each(['Baja', 'Cambio', 'Alta'])('reconoce %s sin inferir el resultado de la sincronización', async accion => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { ...base, antes: {}, despues: { accion }, eventos: [] } })
  expect(await accionEjecutada(base, 'operador', signal)).toBe(accion)
})

it('no mezcla una respuesta de otra persona con la ficha', async () => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { ...base, idObjetivo: '42', antes: {}, despues: { accion: 'Baja' }, eventos: [] } })
  await expect(accionEjecutada(base, 'operador', signal)).rejects.toMatchObject({ status: 409 })
})

it('identifica altas pendientes del mismo correo y permite otras solicitudes', async () => {
  expect(await objetivoAlta('qa@example.invalid')).toMatch(/^[\w-]{43}$/)
  expect(await objetivoAlta('QA@example.invalid')).toBe(await objetivoAlta('qa@example.invalid'))
  expect(await objetivoAlta('qa@example.invalid')).not.toBe(await objetivoAlta('otra@example.invalid'))
  expect(enCurso({ ...base, estado: 'Pendiente' })).toBe(true)
  expect(enCurso({ ...base, estado: 'Aprobada' })).toBe(true)
  expect(enCurso({ ...base, estado: 'Rechazada' })).toBe(false)
})
