import { apiClient, ApiError } from '@/shared/api'
import {
  codigosSchema,
  expedienteSchema,
  EXPEDIENTE_ENDPOINTS as URL,
  type DeclaracionAlta,
  type DocumentoAlta,
  type ParentescoAlta,
  type TipoExpediente,
} from '@/features/organizacion/api/expediente.contract'
import { validar } from '@/features/organizacion/api/organigrama.api'

export const obtenerExpediente = async (tipo: TipoExpediente, id: number, signal?: AbortSignal) =>
  validar(expedienteSchema, await apiClient.get<unknown>(URL.expediente(tipo, id), { signal }))

export const obtenerImpedimentos = async (params: { cargo?: string; tipoComite?: string }, signal?: AbortSignal) =>
  validar(codigosSchema, await apiClient.get<unknown>(URL.impedimentos, { params, signal }))

// La respuesta de una escritura no se usa: el expediente se vuelve a leer
export const declarar = (tipo: TipoExpediente, id: number, body: DeclaracionAlta & { motivo: string }) => apiClient.post<unknown>(URL.declaraciones(tipo, id), body)
export const registrarParentesco = (tipo: TipoExpediente, id: number, body: ParentescoAlta) => apiClient.post<unknown>(URL.parentescos(tipo, id), body)
export const anularParentesco = (id: number, body: { motivo: string; version: number }) => apiClient.post<unknown>(URL.anularParentesco(id), body)
export const anularDocumento = (id: number, body: { motivo: string; version: number }) => apiClient.post<unknown>(URL.anularDocumento(id), body)

export function subirDocumento(tipo: TipoExpediente, id: number, datos: DocumentoAlta) {
  const cuerpo = new FormData()
  for (const [clave, valor] of Object.entries(datos)) cuerpo.set(clave, valor instanceof Blob ? valor : String(valor))
  return apiClient.postForm<unknown>(URL.documentos(tipo, id), cuerpo)
}

export async function leerDocumento(id: number) {
  const { data } = await apiClient.get<Blob>(URL.contenido(id), { responseType: 'blob' })
  if (!(data instanceof Blob)) throw new ApiError('No pudimos leer la respuesta del servidor.', 200, 'respuesta_invalida')
  return data
}
