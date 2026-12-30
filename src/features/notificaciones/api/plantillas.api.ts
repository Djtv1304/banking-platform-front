import { z } from 'zod'

import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import {
  catalogoSchema,
  plantillaDetalleSchema,
  plantillaSchema,
  preferenciasSchema,
  simulacionSchema,
  vistaPreviaSchema,
  type Combinacion,
  type EdicionPreferencias,
  type NuevaSuscripcion,
  type TextoPlantilla,
} from '@/features/notificaciones/api/plantillas.contract'

const BASE = '/api/v1/notificaciones'
const PLANTILLAS = `${BASE}/plantillas`
const version = (id: number) => `${PLANTILLAS}/versiones/${id}`
const cliente = (id: number) => `${BASE}/clientes/${id}`

/** Las fechas vacías viajan como null: rige desde que se aprueba y sin fecha de fin. */
const contenido = (t: TextoPlantilla) => ({
  asunto: t.asunto,
  cuerpo: t.cuerpo,
  vigenciaDesde: t.vigenciaDesde || null,
  vigenciaHasta: t.vigenciaHasta || null,
})

export async function obtenerCatalogo() {
  return catalogoSchema.parse((await apiClient.get(`${PLANTILLAS}/catalogo`)).data)
}
export async function listarPlantillas() {
  return z.array(plantillaSchema).parse((await apiClient.get(PLANTILLAS)).data)
}
export async function obtenerPlantilla(id: number) {
  return plantillaDetalleSchema.parse((await apiClient.get(`${PLANTILLAS}/${id}`)).data)
}
/** Las versiones de número menor que `antesDe`, que es el que dio la consulta previa. */
export async function obtenerVersionesAnteriores(id: number, antesDe: number) {
  return plantillaDetalleSchema.parse((await apiClient.get(`${PLANTILLAS}/${id}`, { params: { antesDe } })).data)
}
export async function verVistaPrevia(datos: { evento: string; canal: string; asunto: string; cuerpo: string }) {
  return vistaPreviaSchema.parse((await apiClient.post(`${PLANTILLAS}/vista-previa`, datos)).data)
}
export async function crearVersion(combinacion: Combinacion, texto: TextoPlantilla) {
  const { data } = await apiClient.post(`${PLANTILLAS}/versiones`, { ...combinacion, ...contenido(texto) })
  return plantillaDetalleSchema.parse(data)
}
export async function editarVersion(id: number, texto: TextoPlantilla) {
  return plantillaDetalleSchema.parse((await apiClient.put(version(id), contenido(texto))).data)
}
export async function descartarVersion(id: number) {
  return plantillaDetalleSchema.parse((await apiClient.post(`${version(id)}/descarte`)).data)
}
export async function enviarAprobacion(id: number) {
  return aceptadaSchema.parse((await apiClient.post(`${version(id)}/solicitud`)).data)
}
export async function subirAdjunto(id: number, archivo: File) {
  const cuerpo = new FormData()
  cuerpo.set('archivo', archivo)
  return plantillaDetalleSchema.parse((await apiClient.postForm(`${version(id)}/adjuntos`, cuerpo)).data)
}
export async function quitarAdjunto(id: number, idAdjunto: number) {
  return plantillaDetalleSchema.parse((await apiClient.delete(`${version(id)}/adjuntos/${idAdjunto}`)).data)
}
export async function descargarAdjunto(id: number, idAdjunto: number) {
  const { data } = await apiClient.get<unknown>(`${version(id)}/adjuntos/${idAdjunto}/contenido`, { responseType: 'blob' })
  if (!(data instanceof Blob) || data.type !== 'application/pdf') {
    throw new ApiError('No pudimos leer la respuesta del archivo.', 200, 'respuesta_invalida')
  }
  return data
}

export async function obtenerPreferencias(id: number) {
  return preferenciasSchema.parse((await apiClient.get(`${cliente(id)}/preferencias`)).data)
}
export async function guardarPreferencias(id: number, datos: EdicionPreferencias) {
  return preferenciasSchema.parse((await apiClient.put(`${cliente(id)}/preferencias`, datos)).data)
}
export async function registrarSuscripcion(id: number, datos: NuevaSuscripcion) {
  return preferenciasSchema.parse((await apiClient.post(`${cliente(id)}/suscripciones`, datos)).data)
}
export async function simularAviso(id: number, evento: string, monto: number | null) {
  return simulacionSchema.parse((await apiClient.post(`${cliente(id)}/preferencias/simulacion`, { evento, monto })).data)
}
