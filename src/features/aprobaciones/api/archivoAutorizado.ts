import { z } from 'zod'
import { apiClient, ApiError } from '@/shared/api'
import { descargarArchivo } from '@/shared/lib/descarga'

export const BITACORA = 'bitacora-auditoria'
const estadoSchema = z.object({
  idSolicitud: z.number().int().positive(),
  estado: z.enum(['disponible', 'consumida', 'vencida', 'incompatible', 'contenido_no_reproducible']),
  venceEn: z.iso.datetime({ offset: true }).nullable(),
})
const ruta = (id: number) => '/api/v1/auditoria/eventos/exportacion/' + id

function invalida(trace?: string) {
  return new ApiError('No se pudo validar la exportación.', 200, 'respuesta_invalida', [], trace)
}

export async function consultarArchivo(id: number, signal: AbortSignal) {
  const res = await apiClient.get<unknown>(ruta(id), { signal })
  const datos = estadoSchema.safeParse(res.data)
  if (res.status !== 200 || !datos.success || datos.data.idSolicitud !== id) throw invalida(res.headers['x-request-id'])
  const { estado, venceEn } = datos.data
  if (estado === 'disponible' && !venceEn) throw invalida(res.headers['x-request-id'])
  return { estado, vence: venceEn ? Date.parse(venceEn) : 0 }
}

export async function descargarCorte(id: number, formato: string, signal: AbortSignal) {
  const pdf = formato === 'PDF'
  if (!pdf && formato !== 'CSV') throw invalida()
  const res = await apiClient.post<Blob>(ruta(id) + '/descarga', undefined, { signal, responseType: 'blob' })
  signal.throwIfAborted()
  const mime = String(res.headers['content-type']).split(';')[0].trim().toLowerCase()
  if (res.status !== 200 || mime !== (pdf ? 'application/pdf' : 'text/csv') || !(res.data instanceof Blob) || !res.data.size) {
    throw invalida(res.headers['x-request-id'])
  }
  const nombre = /filename="?([\w-]+\.(?:csv|pdf))"?(?:;|$)/i.exec(String(res.headers['content-disposition']))?.[1]
  const extension = '.' + formato.toLowerCase()
  descargarArchivo(nombre?.toLowerCase().endsWith(extension) ? nombre : 'bitacora-' + id + extension, res.data)
}
