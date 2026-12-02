import { z } from 'zod'

import { apiClient } from '@/shared/api'
import { AGENCIAS_ENDPOINTS, tipoBovedaAgencia, type AltaBovedaAgencia } from '@/features/organizacion/api/agencias.contract'

export const nombreTipoBoveda = { General: 'General', Mayor: 'Mayor', Menor: 'Pulmón' } as const

const boveda = z.object({
  idBoveda: z.number().int(),
  codigoBoveda: z.string(),
  tipoBoveda: tipoBovedaAgencia,
  idAgencia: z.string(),
  idBovedaSuperior: z.number().int().nullable(),
  estado: z.enum(['A', 'I', 'E']),
})
export type BovedaAgencia = z.infer<typeof boveda>
export type BajaBoveda = 'I' | 'E'
const configuracion = z.object({
  bovedas: boveda.array(),
  superioresMayor: boveda.array(),
  bloqueosActivacion: z.string().array(),
})

const ruta = (idAgencia: string) => AGENCIAS_ENDPOINTS.agencia(idAgencia) + '/bovedas'
export const claveBovedasAgencia = (idAgencia: string) => ['organizacion', 'agencias', idAgencia, 'bovedas'] as const

export async function consultarBovedasAgencia(idAgencia: string, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(ruta(idAgencia), { signal })
  return configuracion.parse(data)
}

export async function crearBovedaAgencia(idAgencia: string, alta: AltaBovedaAgencia) {
  const { data } = await apiClient.post<unknown>(ruta(idAgencia), alta)
  return boveda.parse(data)
}

export async function cambiarEstadoBovedaAgencia(idAgencia: string, idBoveda: number, estado: BajaBoveda) {
  const { data } = await apiClient.patch<unknown>(`${ruta(idAgencia)}/${idBoveda}/estado`, { estado })
  return boveda.parse(data)
}
