import { z } from 'zod'
import { isMessage, translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import { aceptadaSchema, ApiError, apiClient, toApiError } from '@/shared/api'
import { esCedulaValida, hasPermission, PERMISOS } from '@/shared/lib'
import { esRucValido } from '@/features/clientes/lib/identificacion'

export const ENTIDAD_ENDPOINT = '/api/v1/organizacion/entidad'
export const ENTIDAD_KEY = ['organizacion', 'entidad'] as const

// PR backend #323. Los datos de respuesta se conservan aunque su formato sea legado.
export const entidadSchema = z.object({
  idEntidad: z.literal(1),
  ruc: z.string(),
  razonSocial: z.string(),
  nombreComercial: z.string().nullable(),
  tipoOrganizacion: z.string(),
  segmento: z.number().int().min(1).max(5).nullable(),
  numeroResolucionSeps: z.string().nullable(),
  fechaConstitucion: z.iso.date(),
  representanteLegal: z.string(),
  identificacionRepresentante: z.string(),
  telefono: z.string().nullable(),
  email: z.string().nullable(),
  sitioWeb: z.string().nullable(),
  estado: z.enum(['A', 'I']),
  fechaRegistro: z.iso.datetime({
    local: true
  }).or(z.iso.datetime({
    offset: true
  })),
  modificadoPor: z.number().int(),
  codigoInterno: z.string().nullish(),
  direccion: z.string().nullish(),
  codigosControl: z.record(z.string(), z.string()).nullish(),
  datosAdicionales: z.record(z.string(), z.string()).nullish(),
  tipoCooperativa: z.enum(['Abierta', 'Cerrada']).nullish(),
  referenciaAutorizacionTerceros: z.string().nullish()
})

export type Entidad = z.infer<typeof entidadSchema>

// Subconjunto editable por esta pantalla: estado y auditoría son informativos.
const camposEntidadSchema = z.object({
  ruc: z.string().regex(/^[0-9]{10}001$/, 'El RUC debe tener 13 dígitos y terminar en 001.').refine(esRucValido, 'El RUC no es válido.'),
  razonSocial: z.string().trim().min(1).max(250),
  nombreComercial: z.string().max(150).nullable(),
  tipoOrganizacion: z.string().trim().min(1).max(60),
  segmento: z.number().int().min(1).max(5).nullable(),
  numeroResolucionSeps: z.string().max(60).nullable(),
  fechaConstitucion: z.iso.date(),
  representanteLegal: z.string().trim().min(1).max(250),
  // Una persona: cédula, o su RUC (cédula + 001)
  identificacionRepresentante: z.string().regex(/^[0-9]{10}(001)?$/, 'Ingresa la cédula (10 dígitos) o el RUC del representante.')
    .refine(valor => esCedulaValida(valor.slice(0, 10)), 'La cédula del representante no es válida.'),
  telefono: z.string().max(15).nullable(),
  email: z.string().max(150).nullable(),
  sitioWeb: z.string().max(150).nullable(),
  codigoInterno: z.string().max(20).nullable(),
  direccion: z.string().max(250).nullable(),
  codigosControl: z.record(z.string().min(1).max(40), z.string().min(1).max(100)).nullable(),
  datosAdicionales: z.record(z.string().min(1).max(40), z.string().min(1).max(100)).nullable(),
  tipoCooperativa: z.enum(['Abierta', 'Cerrada']).nullable(),
  referenciaAutorizacionTerceros: z.string().max(100).nullable()
})

export const entidadPatchSchema = camposEntidadSchema.partial().strict()
  .refine(v => Object.keys(v).length > 0, 'No hay cambios para guardar.')

// Contrato EntidadCreate de develop (PR #335). El estado inicial se omite:
// backend aplica A; identificador, fecha y autor no se envían desde esta pantalla.
export const entidadCreateSchema = camposEntidadSchema.partial().required({
  ruc: true,
  razonSocial: true,
  fechaConstitucion: true,
  representanteLegal: true,
  identificacionRepresentante: true,
}).strict()

export type EntidadPatch = z.infer<typeof entidadPatchSchema>
export type EntidadCreate = z.infer<typeof entidadCreateSchema>

function respuestaEntidad(data: unknown, status: number, esperado = 200) {
  const result = entidadSchema.safeParse(data)
  if (status !== esperado || !result.success) {
    throw new ApiError('No pudimos confirmar los datos de la cooperativa recibidos del servidor.', status, 'respuesta_invalida')
  }
  return result.data
}

export async function obtenerEntidad(signal?: AbortSignal) {
  const {
    data,
    status
  } = await apiClient.get<unknown>(ENTIDAD_ENDPOINT, {
    signal
  })
  return respuestaEntidad(data, status)
}

export async function editarEntidad(cambios: EntidadPatch) {
  const body = entidadPatchSchema.parse(cambios)
  const {
    data,
    status
  } = await apiClient.patch<unknown>(ENTIDAD_ENDPOINT, body)
  return respuestaEntidad(data, status)
}

export async function crearEntidad(datos: EntidadCreate) {
  const body = entidadCreateSchema.parse(datos)
  const { data, status } = await apiClient.post<unknown>(ENTIDAD_ENDPOINT, body)
  return respuestaEntidad(data, status, 201)
}

export function esEntidadAusente(error: unknown) {
  return error instanceof ApiError && error.status === 404 && error.code === 'ENTIDAD_NO_ENCONTRADA'
}

/** Un error de permisos, transporte u otro 404 no significa que podamos crear. */
export async function consultarExistenciaEntidad() {
  try {
    return await obtenerEntidad()
  } catch (error) {
    if (esEntidadAusente(error)) return null
    throw error
  }
}

/** Consultar por rol; crear o editar los datos exige organizacion:editar */
export function accesoEntidad(roles: readonly string[], permisos: readonly string[] = []) {
  const lista = roles.map(rol => rol.trim().toUpperCase())
  return {
    consulta: lista.some(rol => ['ADMIN', 'ASESOR'].includes(rol)),
    edicion: hasPermission(permisos, PERMISOS.organizacionEditar)
  }
}

export function mensajeErrorEntidad(error: unknown, guardando = false, language: Language = 'es') {
  if (error instanceof z.ZodError) {
    const message = error.issues[0]?.message
    return message && isMessage(message)
      ? translate(language, message)
      : translate(language, 'Revisa los datos de la cooperativa e inténtalo de nuevo.')
  }

  const e = toApiError(error)
  if (e.status === 403) return translate(language, 'No tienes permiso para realizar esta acción sobre la cooperativa.')
  if (guardando && (e.status === null || e.status >= 500 || e.code === 'respuesta_invalida')) {
    return translate(language, 'No pudimos confirmar el guardado. Tu borrador se conserva; puedes reintentar los mismos cambios.')
  }
  if (e.code === 'respuesta_invalida') return translate(language, 'No pudimos confirmar los datos de la cooperativa recibidos del servidor.')
  return e.message
}

/** PAR-003 · Segmento por activos con vigencia: se agrega uno por año y no se reescribe */
export const segmentoVigenciaSchema = z.object({
  anio: z.number().int(),
  fechaCorte: z.iso.date(),
  activosCorte: z.union([z.string(), z.number()]).transform(String),
  segmento: z.number().int().min(1).max(5),
  vigenteDesde: z.iso.date(),
  vigenteHasta: z.iso.date().nullable()
})
export type SegmentoVigencia = z.infer<typeof segmentoVigenciaSchema>
export interface SegmentoRegistro { anio: number; fechaCorte: string; activosCorte: string }

export const SEGMENTOS_ENDPOINT = ENTIDAD_ENDPOINT + '/segmentos'

export async function listarSegmentos(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(SEGMENTOS_ENDPOINT, { signal })
  const result = z.array(segmentoVigenciaSchema).safeParse(data)
  if (!result.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return result.data
}

export async function registrarSegmento(body: SegmentoRegistro) {
  const { data, status } = await apiClient.post<unknown>(SEGMENTOS_ENDPOINT, body)
  const result = segmentoVigenciaSchema.safeParse(data)
  if (!result.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return result.data
}

export type OperacionTerceros = {
  tipoCooperativa: 'Abierta' | 'Cerrada' | null
  referenciaAutorizacionTerceros: string | null
  motivo: string
}

/** No los cambia: queda pendiente de otra persona (202, cola de aprobaciones) */
export async function solicitarOperacionTerceros(body: OperacionTerceros) {
  const { data, status } = await apiClient.post<unknown>(`${ENTIDAD_ENDPOINT}/operacion-terceros`, body)
  const respuesta = aceptadaSchema.safeParse(data)
  if (status !== 202 || !respuesta.success) throw new ApiError('La respuesta del servidor no es válida.', status, 'invalid_response')
  return respuesta.data
}
