import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'
import {
  altaAceptadaSchema,
  cancelacionAceptadaSchema,
  INTERBANCARIAS_ENDPOINTS as RUTAS,
  institucionSchema,
  loteRecibidoSchema,
  loteSchema,
  motivoRechazoSchema,
  ordenDetalleSchema,
  ordenResumenSchema,
  recibidaResumenSchema,
  resolucionSchema,
  resultadoAceptadoSchema,
  type AltaOrdenBody,
  type AsignarTransitoBody,
  type DevolverTransitoBody,
  type EstadoRecibida,
  type RecibidaIndividualBody,
  type ResultadoOrdenBody,
} from '@/features/interbancarias/api/interbancarias.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Consulta el estado antes de repetir la operación.'

function validar<T extends z.ZodType>(schema: T, data: unknown, status: number): z.output<T> {
  const leido = schema.safeParse(data)
  if (!leido.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return leido.data
}

async function leer<T extends z.ZodType>(url: string, schema: T, params?: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(url, { params, signal })
  return validar(schema, data, status)
}

async function escribir<T extends z.ZodType>(url: string, schema: T, body: unknown, clave?: string) {
  const { data, status } = await apiClient.post<unknown>(url, body, clave ? { headers: { 'Idempotency-Key': clave } } : undefined)
  return validar(schema, data, status)
}

/* ---------------- E7-14 · Enviadas ---------------- */

export const listarInstituciones = (signal?: AbortSignal) => leer(RUTAS.instituciones, z.array(institucionSchema), undefined, signal)

/** 202: intención aceptada. Puede quedar en autorización monetaria (TIB-MONETARIA) o con la orden creada (TIB-ORDEN) */
export const crearOrden = (body: AltaOrdenBody, clave: string) => escribir(RUTAS.ordenes, altaAceptadaSchema, body, clave)

export const consultarIntencion = (idIntencion: string, signal?: AbortSignal) =>
  leer(RUTAS.intencion(idIntencion), altaAceptadaSchema, undefined, signal)

/** Cursor por ID: `desdeId` = último ID visto (0 para empezar) */
export const listarOrdenes = (desdeId: number, signal?: AbortSignal) =>
  leer(RUTAS.ordenes, z.array(ordenResumenSchema), { desdeId: String(desdeId) }, signal)

export const obtenerOrden = (idOrden: number, signal?: AbortSignal) => leer(RUTAS.orden(idOrden), ordenDetalleSchema, undefined, signal)

/** 202: el backend encola la cancelación; repetirla devuelve el mismo trabajo */
export const cancelarOrden = (idOrden: number) => escribir(RUTAS.cancelacion(idOrden), cancelacionAceptadaSchema, undefined)

/** Corte con zona horaria (AwareDatetime). Devuelve el lote generado o el ya generado con la misma clave */
export const generarLote = (corte: string, clave: string) => escribir(RUTAS.lotes, loteSchema, { corte }, clave)

export const listarMotivosRechazo = (signal?: AbortSignal) => leer(RUTAS.motivosRechazo, z.array(motivoRechazoSchema), undefined, signal)

export const registrarResultado = (idOrden: number, body: ResultadoOrdenBody, clave: string) =>
  escribir(RUTAS.resultado(idOrden), resultadoAceptadoSchema, body, clave)

export interface ArchivoLote {
  bytes: ArrayBuffer
  nombre: string
  sha256: string | null
}

const NOMBRE_SEGURO = /^[A-Za-z0-9._-]{1,120}$/

/** Nombre de `Content-Disposition` (solo caracteres seguros); si falta, el que fija el backend para TIB-SIM-1 */
export function nombreDeDisposicion(cabecera: unknown, idLote: number): string {
  const porDefecto = `tib-sim-1-${idLote}.csv`
  if (typeof cabecera !== 'string') return porDefecto
  const coincidencia = /filename="?([^";]+)"?/i.exec(cabecera)
  const nombre = coincidencia?.[1]?.trim()
  return nombre && NOMBRE_SEGURO.test(nombre) ? nombre : porDefecto
}

/** Bytes inmutables del lote tal como los generó el servidor, con su SHA-256 declarado */
export async function descargarArchivoLote(idLote: number): Promise<ArchivoLote> {
  // Blob: si falla, el interceptor recupera el ProblemDetails del cuerpo
  const { data, headers } = await apiClient.get<Blob>(RUTAS.archivoLote(idLote), { responseType: 'blob' })
  const sha = headers?.['x-content-sha256']
  return {
    bytes: await data.arrayBuffer(),
    nombre: nombreDeDisposicion(headers?.['content-disposition'], idLote),
    sha256: typeof sha === 'string' && /^[0-9a-f]{64}$/i.test(sha) ? sha.toLowerCase() : null,
  }
}

/* ---------------- E7-15 · Recibidas ---------------- */

export const recibirIndividual = (body: RecibidaIndividualBody, clave: string) => escribir(RUTAS.recibidas, loteRecibidoSchema, body, clave)

/** multipart/form-data con el campo `archivo` (text/csv). El servidor aplica los límites de la agencia */
export async function recibirArchivo(archivo: File, clave: string) {
  const formulario = new FormData()
  // El backend exige nombre .csv y tipo text/csv en la parte, sea cual sea el tipo que asignó el sistema operativo
  formulario.set('archivo', new File([archivo], archivo.name, { type: 'text/csv' }))
  const { data, status } = await apiClient.postForm<unknown>(RUTAS.recibidasLotes, formulario, { headers: { 'Idempotency-Key': clave } })
  return validar(loteRecibidoSchema, data, status)
}

export const obtenerLoteRecibido = (idLote: number, signal?: AbortSignal) =>
  leer(RUTAS.loteRecibido(idLote), loteRecibidoSchema, undefined, signal)

export interface FiltroRecibidas {
  idLote?: number
  estado?: EstadoRecibida
}

export function listarRecibidas(desdeId: number, filtro: FiltroRecibidas, signal?: AbortSignal) {
  const params: Record<string, string> = { desdeId: String(desdeId) }
  if (filtro.idLote) params.idLote = String(filtro.idLote)
  if (filtro.estado) params.estado = filtro.estado
  return leer(RUTAS.recibidas, z.array(recibidaResumenSchema), params, signal)
}

export const asignarTransito = (idRecibida: number, body: AsignarTransitoBody, clave: string) =>
  escribir(RUTAS.asignacion(idRecibida), resolucionSchema, body, clave)

export const devolverTransito = (idRecibida: number, body: DevolverTransitoBody, clave: string) =>
  escribir(RUTAS.devolucion(idRecibida), resolucionSchema, body, clave)

export const obtenerResolucion = (idResolucion: number, signal?: AbortSignal) =>
  leer(RUTAS.resolucion(idResolucion), resolucionSchema, undefined, signal)
