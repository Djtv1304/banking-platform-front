import type { z } from 'zod'
import { ApiError, apiClient } from '@/shared/api'
import { entradaColorTemaSchema, entradaSchema, listaSchema, parametroSchema, pendienteSchema, registradoSchema, temaInstitucionalSchema, type EntradaValor } from '@/features/parametros/api/parametros.contract'
import { CLAVE_COLOR_TEMA } from '@/features/parametros/lib/tema-color'

export const TEMA_INSTITUCIONAL_KEY = ['parametros', 'tema'] as const

export interface FiltrosParametros { buscar?: string; modulo?: string; estado?: string; idAgencia?: string; page?: number }
const base = '/api/v1/parametros'
export const BASE_HISTORIAL_AUDITORIA = '/api/v1/seguridad/historial-parametros'
function validar<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data)
  if (!r.success) throw new ApiError('La respuesta del servicio de parámetros no es válida.', null, 'respuesta_invalida')
  return r.data
}
export async function listarParametros(filtros: FiltrosParametros, signal?: AbortSignal, auditoria = false) {
  const { data } = await apiClient.get<unknown>(auditoria ? BASE_HISTORIAL_AUDITORIA : base, { params: filtros, signal })
  return validar(listaSchema, data)
}
export async function consultarParametro(clave: string, idAgencia: string | null, signal?: AbortSignal, auditoria = false) {
  const { data } = await apiClient.get<unknown>(`${auditoria ? BASE_HISTORIAL_AUDITORIA : base}/${encodeURIComponent(clave)}`, { params: idAgencia ? { idAgencia } : {}, signal })
  return validar(parametroSchema, data)
}
export async function programarValor(clave: string, entrada: EntradaValor) {
  const { data, status } = await apiClient.post<unknown>(`${base}/${encodeURIComponent(clave)}/valores`, entradaSchema.parse(entrada))
  if (status === 202) return { tipo: 'pendiente' as const, ...validar(pendienteSchema, data) }
  if (status === 201) return { tipo: 'registrado' as const, ...validar(registradoSchema, data) }
  throw new ApiError('El servidor no confirmó el registro ni una solicitud de aprobación.', status, 'respuesta_invalida')
}
export type ResultadoDestino =
  | { idAgencia: string | null; tipo: 'registrado'; idParametroValor: number }
  | { idAgencia: string | null; tipo: 'pendiente'; idSolicitud: number }
  | { idAgencia: string | null; tipo: 'error'; error: unknown }

/**
 * El backend registra un valor por alcance (IdAgencia o global). Para varias agencias se envia
 * una solicitud por destino, en orden, y se informa el resultado de cada una: un fallo no
 * deshace las que ya se registraron.
 */
export async function programarEnAlcance(clave: string, valor: string, vigenciaDesde: string, destinos: (string | null)[]): Promise<ResultadoDestino[]> {
  const resultados: ResultadoDestino[] = []
  for (const idAgencia of destinos) {
    try {
      const r = await programarValor(clave, { valor, vigenciaDesde, idAgencia })
      resultados.push(r.tipo === 'pendiente' ? { idAgencia, tipo: 'pendiente', idSolicitud: r.idSolicitud } : { idAgencia, tipo: 'registrado', idParametroValor: r.idParametroValor })
    } catch (error) {
      resultados.push({ idAgencia, tipo: 'error', error })
    }
  }
  return resultados
}
export async function cancelarValor(clave: string, id: number, agencia: string | null) {
  const { data, status } = await apiClient.delete<unknown>(`${base}/${encodeURIComponent(clave)}/valores/${id}`, { params: agencia ? { idAgencia: agencia } : {} })
  if (status === 204) return { tipo: 'cancelado' as const }
  if (status === 202) return { tipo: 'pendiente' as const, ...validar(pendienteSchema, data) }
  throw new ApiError('No se pudo confirmar la cancelación. Consulta el estado antes de volver a intentarlo.', status, 'respuesta_invalida')
}

export async function obtenerTemaInstitucional(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(`${base}/tema`, { signal })
  return validar(temaInstitucionalSchema, data)
}

export async function guardarColorTema(valor: string, vigenciaDesde: string) {
  const body = entradaColorTemaSchema.parse({ valor, vigenciaDesde })
  const { data, status } = await apiClient.post<unknown>(`${base}/${encodeURIComponent(CLAVE_COLOR_TEMA)}/valores`, body)
  if (status === 201 || status === 200) return data
  throw new ApiError('No se pudo actualizar el color institucional.', status, 'respuesta_invalida')
}
