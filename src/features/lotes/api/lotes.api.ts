import { z } from 'zod'

import { apiClient } from '@/shared/api'
import {
  definicionSchema,
  loteDetalleSchema,
  loteSchema,
  programacionSchema,
  type DefinicionNueva,
} from '@/features/lotes/api/lotes.contract'

const BASE = '/api/v1/sistema/lotes'

export async function listarDefiniciones() {
  const { data } = await apiClient.get(`${BASE}/definiciones`)
  return z.array(definicionSchema).parse(data)
}

export async function crearDefinicion(definicion: DefinicionNueva) {
  const { data } = await apiClient.post(`${BASE}/definiciones`, definicion)
  return definicionSchema.parse(data)
}

/** El cuerpo es el archivo; el total de filas y las sumas los declara quien carga */
export async function cargarLote(definicion: number, archivo: File, totalFilas: number, controles: Record<string, string>) {
  const params = new URLSearchParams({ definicion: String(definicion), archivo: archivo.name, totalFilas: String(totalFilas) })
  for (const [columna, suma] of Object.entries(controles)) params.append('control', `${columna}:${suma}`)
  const { data } = await apiClient.post(`${BASE}?${params}`, archivo, { headers: { 'Content-Type': 'application/octet-stream' } })
  return loteDetalleSchema.parse(data)
}

export async function listarLotes() {
  const { data } = await apiClient.get(BASE)
  return z.array(loteSchema).parse(data)
}

export async function obtenerLote(idLote: number) {
  const { data } = await apiClient.get(`${BASE}/${idLote}`)
  return loteDetalleSchema.parse(data)
}

/** Sin `filas` reintenta las rechazadas tal como están */
export async function reprocesarLote(idLote: number, filas: { numeroFila: number; datos: Record<string, unknown> }[]) {
  const { data } = await apiClient.post(`${BASE}/${idLote}/reproceso`, { filas })
  return loteDetalleSchema.parse(data)
}

export async function programarExportacion(idDefinicion: number, cadaMinutos: number) {
  const { data } = await apiClient.post(`${BASE}/programaciones`, { idDefinicion, cadaMinutos })
  return programacionSchema.parse(data)
}
