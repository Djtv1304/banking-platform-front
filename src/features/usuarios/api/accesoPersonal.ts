import { z } from 'zod'
import { apiClient, ApiError } from '@/shared/api'
import { politicaSchema } from '@/features/parametros/api/politicas'

const fecha = z.iso.datetime({ offset: true }).nullable()
export const referenciaSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{3,59}$/)
const estadoPersonal = z.object({
  idUsuario: z.number().int().positive(), estado: z.string(), vigenteDesde: fecha, vigenteHasta: fecha,
  baja: fecha, soporteTemporal: z.boolean(), intentosFallidos: z.number().int().nonnegative(),
  bloqueoHasta: fecha, bloqueoTemporal: z.boolean(), identidadVerificada: z.boolean(),
  fueraDeVigencia: z.boolean(), inactivoPorDesuso: z.boolean(), politica: politicaSchema,
})
const ruta = (id: number) => '/api/v1/usuarios/' + id + '/acceso'

export async function leerAcceso(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(ruta(id), { signal })
  return estadoPersonal.extend({ idUsuario: z.literal(id) }).parse(data)
}

export async function desbloquear(id: number, referencia: string) {
  const { status } = await apiClient.post(ruta(id) + '/desbloquear', { referencia: referenciaSchema.parse(referencia) })
  if (status !== 204) throw new ApiError('', status, 'respuesta_invalida')
}
