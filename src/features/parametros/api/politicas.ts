import { z } from 'zod'
import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import { hoyEcuador } from '@/features/parametros/lib/validacion'
import type { Parametro } from '@/features/parametros/api/parametros.contract'

export const controles = [
  { campo: 'intentos', clave: 'SEG_INTENTOS_MAX', nombre: 'Intentos fallidos', min: 1, max: 3, unidad: 'intentos' },
  { campo: 'minutosBloqueo', clave: 'SEG_BLOQUEO_MIN', nombre: 'Duración del bloqueo', min: 30, max: 32767, unidad: 'min' },
  { campo: 'diasSinUso', clave: 'SEG_DESUSO_DIAS', nombre: 'Inactivación por desuso', min: 1, max: 90, unidad: 'días' },
  { campo: 'minutosInactividad', clave: 'SES_INACTIVIDAD_MIN', nombre: 'Cierre por inactividad', min: 5, max: 15, unidad: 'min' },
] as const
export type Control = typeof controles[number]
export const controlPersonal = (clave: string) => controles.find(c => c.clave === clave)
const rango = (c: Control) => z.number().int().min(c.min).max(c.max)
export const politicaSchema = z.object({
  intentos: rango(controles[0]), minutosBloqueo: rango(controles[1]),
  diasSinUso: rango(controles[2]), minutosInactividad: rango(controles[3]),
})

export async function leerPolitica(signal: AbortSignal) {
  const { data } = await apiClient.get<unknown>('/api/v1/usuarios/acceso/politica', { signal })
  return politicaSchema.parse(data)
}

export function primeraFecha(p: Parametro, hoy = hoyEcuador()) {
  const ultima = [p.valorActual, p.proximoValor, ...p.valoresProgramados, ...p.historial]
    .filter(v => v?.estado === 'A' && v.idAgencia === null)
    .reduce((max, v) => v && v.vigenciaDesde > max ? v.vigenciaDesde : max, '')
  if (ultima < hoy) return hoy
  const fecha = new Date(ultima + 'T00:00:00Z')
  fecha.setUTCDate(fecha.getUTCDate() + 1)
  return fecha.toISOString().slice(0, 10)
}

export function propuesta(c: Control, valor: string, vigenciaDesde: string, minimo: string) {
  return z.object({
    valor: z.string().regex(/^[1-9]\d*$/).refine(v => rango(c).safeParse(Number(v)).success),
    vigenciaDesde: z.iso.date().refine(d => d >= minimo),
  }).safeParse({ valor, vigenciaDesde })
}

export async function solicitarPolitica(p: Parametro, valor: string, fecha: string) {
  const c = controlPersonal(p.clave)
  if (!c || !p.puedeEditar || p.estado !== 'A' || p.agenciaConsultada !== null) throw new Error()
  const body = propuesta(c, valor, fecha, primeraFecha(p))
  if (!body.success) throw new Error()
  return enviarPolitica(c.clave, body.data)
}

export async function enviarPolitica(clave: Control['clave'] | 'SEG_POLITICA_ROLES', body: { valor: string; vigenciaDesde: string }) {
  const { data, status, headers } = await apiClient.post<unknown>('/api/v1/parametros/' + clave + '/valores', body)
  const solicitud = aceptadaSchema.safeParse(data)
  if (status !== 202 || !solicitud.success) throw new ApiError('', status, 'respuesta_invalida', [], headers?.['x-request-id'])
  return solicitud.data.idSolicitud
}
