import { z } from 'zod'
import type { AxiosResponse } from 'axios'
import { ApiError } from '@/shared/api/errors'

export class AutorizacionPendiente extends Error {
  readonly idSolicitud: number
  readonly estado: 'Pendiente' | 'Aprobada'
  constructor(id: number, estado: 'Pendiente' | 'Aprobada') {
    super('SEG-EXPORTAR')
    this.idSolicitud = id
    this.estado = estado
  }
}

const pendiente = z.object({
  idSolicitud: z.number().int().positive(), estado: z.enum(['Pendiente', 'Aprobada']), requiereAprobacion: z.literal(true),
})

export async function recibirArchivo<T>(respuesta: Promise<AxiosResponse<T>>, signal?: AbortSignal) {
  const res = await respuesta
  signal?.throwIfAborted()
  if (res.status === 200) return res
  const invalida = new ApiError('No se pudo validar la exportación.', res.status, 'respuesta_invalida')
  const mime = String(res.headers?.['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  if (res.status !== 202 || mime !== 'application/json') throw invalida
  let body: unknown = res.data instanceof Blob ? await res.data.text() : res.data
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { throw invalida }
  }
  const solicitud = pendiente.safeParse(body)
  if (!solicitud.success) throw invalida
  throw new AutorizacionPendiente(solicitud.data.idSolicitud, solicitud.data.estado)
}
