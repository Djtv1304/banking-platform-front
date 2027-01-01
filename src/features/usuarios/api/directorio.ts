import { z } from 'zod'
import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import { leerAcceso } from '@/features/usuarios/api/accesoPersonal'
import { obtenerUsuario } from '@/features/usuarios/api/usuarios.api'
import { crearUsuarioSchema, rolUsuarioSchema } from '@/features/usuarios/api/usuarios.contract'
import { rolesDirectorio } from '@/features/usuarios/lib/vigenciaDirectorio'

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
const resumen = z.object({
  procesados: cantidad, modificados: cantidad, errores: cantidad,
  yaAplicados: cantidad.default(0), pendientesReintento: cantidad.default(0),
})
const base = '/api/v1/usuarios/directorio'

export async function solicitarMovimiento(m: z.input<typeof movimientoSchema>) {
  const { data, status } = await apiClient.post<unknown>(base + '/movimientos', movimientoSchema.parse(m))
  const respuesta = aceptadaSchema.safeParse(data)
  if (status !== 202 || !respuesta.success) throw new ApiError('Consulta Aprobaciones antes de repetir la solicitud.', status, 'respuesta_invalida')
  return { tipo: 'solicitud' as const, solicitud: respuesta.data }
}

export type CambioDirectorio = { desde?: string | null; hasta?: string | null; soporte?: boolean }

/**
 * Cambia la vigencia. El movimiento la reemplaza completa y lleva todos los roles, así que lo que no se pide cambiar se lee del servidor justo
 * antes de enviar, para conservarlo tal cual. Una fecha en null elimina ese límite.
 */
export async function solicitarCambio(usuario: number, cambios: CambioDirectorio) {
  const [acceso, roles] = await Promise.all([
    leerAcceso(usuario), obtenerUsuario(usuario).then(rolesDirectorio),
  ])
  if (!roles?.length) throw new ApiError('No se pudieron identificar todos los roles actuales.', 409, 'ROLES_NO_IDENTIFICADOS')
  const { desde = acceso.vigenteDesde, hasta = acceso.vigenteHasta, soporte = acceso.soporteTemporal } = cambios
  return solicitarMovimiento({
    accion: 'Cambio', usuario, roles, soporte, desde: desde ?? undefined, hasta: hasta ?? undefined,
  })
}

export async function sincronizarDirectorio() {
  const { data, status, headers } = await apiClient.post<unknown>(base + '/sincronizar')
  const respuesta = resumen.safeParse(data)
  if (status !== 200 || !respuesta.success) throw new ApiError('No se pudo confirmar la sincronización.', status, 'respuesta_invalida')
  const conteo = respuesta.data
  const traza = headers?.['x-request-id']
  const parcial = (conteo.errores > 0 || conteo.pendientesReintento > 0) && typeof traza === 'string' && /^[A-Za-z0-9._-]{8,64}$/.test(traza)
    ? new ApiError('', status, 'SINCRONIZACION_PARCIAL', [], traza) : undefined
  return { conteo, parcial }
}
