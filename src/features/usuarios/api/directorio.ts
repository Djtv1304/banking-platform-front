import { z } from 'zod'
import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import { crearUsuarioSchema, rolUsuarioSchema } from '@/features/usuarios/api/usuarios.contract'

const usuario = z.number().int().positive()
const fecha = z.iso.datetime({ offset: true }).optional()
export const movimientoSchema = z.discriminatedUnion('accion', [
  z.strictObject({ accion: z.literal('Alta'), alta: crearUsuarioSchema }),
  z.strictObject({ accion: z.literal('Baja'), usuario }),
  z.strictObject({
    accion: z.literal('Cambio'), usuario, desde: fecha, hasta: fecha,
    roles: z.array(rolUsuarioSchema).min(1).max(8), soporte: z.boolean(),
  }),
]).refine(m => m.accion !== 'Cambio' || (
  new Set(m.roles).size === m.roles.length &&
  (!m.soporte || (m.desde && m.hasta)) &&
  (!m.desde || !m.hasta || Date.parse(m.desde) < Date.parse(m.hasta))
))

const cantidad = z.number().int().nonnegative()
const resumen = z.object({ procesados: cantidad, modificados: cantidad, errores: cantidad })
const base = '/api/v1/usuarios/directorio'

export async function solicitarMovimiento(m: z.input<typeof movimientoSchema>) {
  const { data, status } = await apiClient.post<unknown>(base + '/movimientos', movimientoSchema.parse(m))
  const respuesta = aceptadaSchema.safeParse(data)
  if (status !== 202 || !respuesta.success) throw new ApiError('Consulta Aprobaciones antes de repetir la solicitud.', status, 'respuesta_invalida')
  return { tipo: 'solicitud' as const, solicitud: respuesta.data }
}

export async function sincronizarDirectorio() {
  const { data, status, headers } = await apiClient.post<unknown>(base + '/sincronizar')
  const respuesta = resumen.safeParse(data)
  if (status !== 200 || !respuesta.success) throw new ApiError('No se pudo confirmar la sincronización.', status, 'respuesta_invalida')
  const conteo = respuesta.data
  const traza = headers?.['x-request-id']
  const parcial = conteo.errores && typeof traza === 'string' && /^[A-Za-z0-9._-]{8,64}$/.test(traza)
    ? new ApiError('', status, 'SINCRONIZACION_PARCIAL', [], traza) : undefined
  return { conteo, parcial }
}
