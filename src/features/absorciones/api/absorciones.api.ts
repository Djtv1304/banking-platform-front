import { z } from 'zod'

import { apiClient } from '@/shared/api'
import {
  absorcionSchema,
  equivalenciaSchema,
  preparacionSchema,
  simulacionSchema,
  type AbsorcionNueva,
  type Anexo,
  type Equivalencia,
} from '@/features/absorciones/api/absorciones.contract'

const BASE = '/api/v1/sistema/absorciones'
const FORMATOS: Record<string, string> = { xlsx: 'EXCEL', xml: 'XML', json: 'JSON' }

export async function listarAbsorciones() {
  const { data } = await apiClient.get(BASE)
  return z.array(absorcionSchema).parse(data)
}

export async function crearAbsorcion(nueva: AbsorcionNueva) {
  const { data } = await apiClient.post(BASE, nueva)
  return absorcionSchema.parse(data)
}

export async function listarEquivalencias(id: number) {
  const { data } = await apiClient.get(`${BASE}/${id}/equivalencias`)
  return z.array(equivalenciaSchema).parse(data)
}

export async function guardarEquivalencias(id: number, equivalencias: Equivalencia[]) {
  await apiClient.put(`${BASE}/${id}/equivalencias`, { equivalencias })
}

/** El cuerpo es el archivo; el formato sale de su extensión */
export async function cargarAnexo(id: number, anexo: Anexo, archivo: File) {
  const formato = FORMATOS[archivo.name.split('.').pop()?.toLowerCase() ?? ''] ?? 'JSON'
  const params = new URLSearchParams({ formato, archivo: archivo.name })
  await apiClient.put(`${BASE}/${id}/anexos/${anexo}?${params}`, archivo, { headers: { 'Content-Type': 'application/octet-stream' } })
}

export async function simularAbsorcion(id: number) {
  const { data } = await apiClient.get(`${BASE}/${id}/simulacion`)
  return simulacionSchema.parse(data)
}

/** Prepara en tandas hasta que no quede nada; cada tanda queda guardada */
export async function prepararAbsorcion(id: number, avance: (pendientes: number) => void) {
  let anterior = Number.POSITIVE_INFINITY
  for (;;) {
    const { data } = await apiClient.post(`${BASE}/${id}/preparacion?limite=50`)
    const paso = preparacionSchema.parse(data)
    avance(paso.pendientes)
    // Sin avance no se insiste
    if (paso.pendientes === 0 || paso.pendientes >= anterior) return paso
    anterior = paso.pendientes
  }
}

export async function solicitarCorte(id: number) {
  const { data } = await apiClient.post(`${BASE}/${id}/corte`)
  return z.object({ idSolicitud: z.number() }).parse(data).idSolicitud
}
