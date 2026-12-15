import { z } from 'zod'
import type { QueryClient } from '@tanstack/react-query'
import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'

const base = '/api/v1/parametros/comisiones'
export const OPERACION_TARIFA_COMISION = 'PAR-COMISION'
export const CLAVE_GESTION_COMISIONES = ['catalogos', 'comisiones', 'gestion'] as const

export function invalidarComisiones(cliente: QueryClient) {
  return Promise.all([
    cliente.invalidateQueries({ queryKey: ['catalogos', 'comisiones'] }),
    cliente.invalidateQueries({ queryKey: ['catalogos', 'administracion', 'comisiones'] }),
  ])
}
const estado = z.enum(['A', 'I'])
const vigencia = { vigenciaDesde: z.iso.date(), vigenciaHasta: z.iso.date().nullable() }
const comision = z.object({
  idComision: z.number().int().positive(), codigoComision: z.string(), tipoComision: z.string(),
  tipoCalculo: z.string(), valor: z.number(), montoMinimo: z.number().nullable(),
  montoMaximo: z.number().nullable(), idCanal: z.number(), descripcion: z.string(),
  ...vigencia, estado, idCuentaContableIngreso: z.number().int().nullable(),
  asociaciones: z.array(z.object({
    idComisionTipoTransaccion: z.number().int(), codigoTipoTransaccion: z.string(),
    ...vigencia, estado, registradoPor: z.number().int(),
  })),
})
export const tarifaHistorica = z.object({
  idComision: z.number().int().positive(), ...vigencia, valor: z.string().regex(/^\d+(?:\.\d+)?$/),
})
export type Comision = z.infer<typeof comision>
type Metadatos = Pick<Comision, 'descripcion' | 'estado' | 'idCuentaContableIngreso'>
export type CambioComision =
  | (Partial<Metadatos> & { valor?: never; vigenciaDesde?: never })
  | { valor: string; vigenciaDesde: string; descripcion?: never; estado?: never; idCuentaContableIngreso?: never }

export function cambiosMetadatos(actual: Metadatos, nuevo: Metadatos): Partial<Metadatos> {
  return {
    ...(nuevo.descripcion !== actual.descripcion && { descripcion: nuevo.descripcion }),
    ...(nuevo.estado !== actual.estado && { estado: nuevo.estado }),
    ...(nuevo.idCuentaContableIngreso !== actual.idCuentaContableIngreso && { idCuentaContableIngreso: nuevo.idCuentaContableIngreso }),
  }
}

export function resultadoComision(status: number, data: unknown) {
  if (status === 202) return { tipo: 'solicitud' as const, ...aceptadaSchema.parse(data) }
  if (status === 200) return { tipo: 'actualizada' as const, comision: comision.parse(data) }
  throw new ApiError('El servidor no confirmó el cambio de comisión.', status, 'RESPUESTA_COMISION_INVALIDA')
}

export async function listarComisiones(signal?: AbortSignal) {
  return comision.array().parse((await apiClient.get(base, { signal })).data)
}

export async function consultarTarifa(id: number, fecha: string, signal?: AbortSignal) {
  return tarifaHistorica.parse((await apiClient.get(`${base}/${id}/tarifa`, { params: { fecha }, signal })).data)
}

export async function cambiarComision(id: number, cambio: CambioComision) {
  const { status, data } = await apiClient.patch(`${base}/${id}`, cambio)
  return resultadoComision(status, data)
}

/*
 * E7-05 / E1-12 · Asociación a tipos de transacción y reglas de exoneración (parametros/router.py y service.py).
 * - POST /parametros/comisiones { idComision, idCanal, codigoTipoTransaccion, vigenciaDesde, vigenciaHasta? } → 201 con
 *   la comisión. El canal es el de la comisión (422 CANAL_COMISION_INCOMPATIBLE) y la vigencia, dentro de la suya
 *   (422 VIGENCIA_FUERA_DE_COMISION); otra comisión activa para la misma operación, canal y fechas → 409
 *   COMISION_VIGENCIA_SOLAPADA. Repetir la misma asociación no duplica.
 * - GET /parametros/exoneraciones?idComision · POST /parametros/exoneraciones → 201 · PATCH /exoneraciones/{id} → 200.
 *   Alcance: producto o subproducto y tipo de cliente, todos opcionales. Al cobrar gana la de menor `prioridad` y
 *   la más específica solo desempata (#759); dos aplicables iguales responden 409 EXONERACION_AMBIGUA en el cobro. Los
 *   porcentajes no se acumulan. Una sola regla activa por alcance y vigencia (409 EXONERACION_VIGENCIA_SOLAPADA). Inicio no pasado.
 * Escribe ADMIN; leen ADMIN, SUPERVISOR y ASESOR. No pasan por aprobación: solo el cambio de tarifa la pide.
 */
const baseParametros = '/api/v1/parametros'

export interface Asociacion {
  idComision: number
  idCanal: number
  codigoTipoTransaccion: string
  vigenciaDesde: string
  vigenciaHasta: string | null
}

export async function asociarComision(asociacion: Asociacion) {
  return comision.parse((await apiClient.post(base, asociacion)).data)
}

const porcentaje = z.union([z.string(), z.number()]).transform(Number).pipe(z.number().min(0).max(100))
export const exoneracionSchema = z.object({
  idExoneracion: z.number().int().positive(),
  idComision: z.number().int().positive(),
  idProducto: z.number().int().nullable(),
  idSubProducto: z.number().int().nullable(),
  tipoCliente: z.enum(['Natural', 'Juridico']).nullable(),
  operacionesGratisMes: z.number().int().nullable(),
  porcentajeExonerado: porcentaje,
  ...vigencia,
  estado,
  /** #759 · Opcional y único (409 EXONERACION_CODIGO_DUPLICADO); solo se fija en el alta */
  codigo: z.string().nullable(),
  /** #759 · 1 a 32767, 100 por defecto: la de menor número se evalúa primero y la especificidad solo desempata */
  prioridad: z.number().int(),
})
export type Exoneracion = z.infer<typeof exoneracionSchema>
export type EntradaExoneracion = Omit<Exoneracion, 'idExoneracion' | 'porcentajeExonerado'> & { porcentajeExonerado: string }
export type CambioExoneracion = Partial<Omit<EntradaExoneracion, 'idComision' | 'codigo'>>

export async function listarExoneraciones(idComision: number, signal?: AbortSignal) {
  const { data } = await apiClient.get(`${baseParametros}/exoneraciones`, { params: { idComision }, signal })
  return exoneracionSchema.array().parse(data)
}

export async function crearExoneracion(entrada: EntradaExoneracion) {
  return exoneracionSchema.parse((await apiClient.post(`${baseParametros}/exoneraciones`, entrada)).data)
}

export async function cambiarExoneracion(idExoneracion: number, cambio: CambioExoneracion) {
  return exoneracionSchema.parse((await apiClient.patch(`${baseParametros}/exoneraciones/${idExoneracion}`, cambio)).data)
}
