import { z } from 'zod'
import { apiClient } from '@/shared/api'
import { CLIENTES_ENDPOINTS } from '@/features/clientes/api/clientes.contract'

const tutorSchema = z.object({
  idRelacion: z.number(),
  nombre: z.string(),
  /** Documento enmascarado; el backend todavía no lo envía en el historial */
  identificacion: z.string().nullish(),
  fechaInicio: z.iso.date(),
  fechaFin: z.iso.date().nullable(),
  tipoRespaldoAlta: z.string().nullable(),
  respaldoAlta: z.string().nullable(),
  tipoRespaldoFin: z.string().nullable(),
  respaldoFin: z.string().nullable(),
  idArchivoSoporteAlta: z.number().int().positive().nullish(),
  idArchivoSoporteFin: z.number().int().positive().nullish(),
  creadoPor: z.number().nullable(),
  fechaCreacion: z.string(),
  finalizadoPor: z.number().nullable(),
  finalizadoEn: z.string().nullable(),
})
const historialSchema = z.object({
  admiteTutor: z.boolean(),
  idVigente: z.number().nullable(),
  historial: z.array(tutorSchema),
})
export type Tutor = z.infer<typeof tutorSchema>
export type AltaTutor = {
  idClienteRelacionado: number
  fechaEfectiva: string
  tipoRespaldo: string
  referenciaRespaldo: string
  revisionCorreoTutor?: string
  idArchivoSoporteAlta?: number
}

const ruta = (id: number) => `${CLIENTES_ENDPOINTS.detalle(id)}/relaciones/tutor`

export async function consultarTutor(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(ruta(id), { signal })
  return historialSchema.parse(data)
}

export async function guardarTutor(id: number, datos: AltaTutor, anterior: number | null, idArchivoSoporteFin?: number) {
  if (anterior === null) {
    await apiClient.post(ruta(id), datos)
  } else {
    await apiClient.post(`${ruta(id)}/relevo`, { ...datos, idRelacionAnterior: anterior, ...(idArchivoSoporteFin ? { idArchivoSoporteFin } : {}) })
  }
}

export async function consultarRequisitosAlta(signal?: AbortSignal) {
  const { data } = await apiClient.get('/api/v1/clientes/registro/requisitos', { signal })
  return z.object({ edadMayoria: z.number().int().positive(), fechaActual: z.iso.date() }).parse(data)
}

const correoRevisionSchema = z.object({ correo: z.string(), revision: z.uuid() })
const rutaContacto = (id: number) => `${CLIENTES_ENDPOINTS.detalle(id)}/contacto-tutor`

export async function consultarCorreoTutor(tutor: number, signal?: AbortSignal, titular?: number) {
  const url = titular === undefined
    ? `/api/v1/clientes/registro/tutores/${tutor}/correo`
    : `${ruta(titular)}/candidatos/${tutor}/correo`
  const { data } = await apiClient.get<unknown>(url, { signal })
  return correoRevisionSchema.parse(data)
}

export async function consultarContactoTutor(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(rutaContacto(id), { signal })
  return z.object({
    estado: z.enum(['Propio', 'Tutor', 'Pendiente']), correo: z.string().nullable(), admiteTutor: z.boolean(),
  }).parse(data)
}

export async function revisarContactoTutor(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(`${rutaContacto(id)}/revision`, { signal })
  return correoRevisionSchema.extend({ idRelacion: z.number().int().positive() }).parse(data)
}

export async function confirmarContactoTutor(id: number, datos: { idRelacion: number; revision: string }) {
  await apiClient.put(rutaContacto(id), datos)
}
