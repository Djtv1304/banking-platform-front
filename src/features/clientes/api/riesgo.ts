import { z } from 'zod'
import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import { hasPermission, PERMISOS } from '@/shared/lib'

export const NIVELES_LAFT = ['Bajo', 'Medio', 'Alto'] as const
export const RESULTADOS_RIESGO = ['Aprobado', 'Observado', 'Rechazado'] as const

export const MAX_ANTECEDENTES = 30

/**
 * E5-06 · Lo que declara el personal: si es PEP y TODOS los antecedentes encontrados.
 * El nivel LAFT y el resultado los calcula el backend; el formulario no puede elegirlos.
 */
export const riesgoCreateSchema = z.object({
  esPEP: z.boolean({ error: 'Indica si es una persona expuesta políticamente.' }),
  antecedentes: z.array(z.number().int().positive()).max(MAX_ANTECEDENTES)
    .refine((ids) => new Set(ids).size === ids.length, 'Cada antecedente se marca una sola vez.'),
  observaciones: z.string().trim().max(250, 'Usa hasta 250 caracteres.').nullable(),
})

/** Resultado calculado por el backend */
const riesgoDatosSchema = z.object({
  nivelRiesgoLAFT: z.enum(NIVELES_LAFT),
  esPEP: z.boolean(),
  resultadoEvaluacion: z.enum(RESULTADOS_RIESGO),
  tieneAntecedentes: z.boolean(),
  idTipoAntecedente: z.number().int().positive().nullable(),
  /** Todos los antecedentes marcados (vacío en evaluaciones anteriores a E5-06) */
  antecedentes: z.array(z.number().int().positive()).default([]),
  observaciones: z.string().nullable(),
})

export const riesgoSchema = z.object({
  ...riesgoDatosSchema.shape,
  idEvaluacion: z.number().int().positive(),
  idCliente: z.number().int().positive(),
  fechaEvaluacion: z.iso.datetime({ offset: true }).or(z.iso.datetime({ local: true })),
  evaluador: z.number().int(),
  esVigente: z.boolean(),
  vigenteHasta: z.iso.date().nullable().optional(),
  idSolicitud: z.number().int().positive().nullable().optional(),
})

export const registradoSchema = riesgoSchema.safeExtend({ estadoCliente: z.string().min(1) })

export const tipoAntecedenteSchema = z.object({
  idTipoAntecedente: z.number().int().positive(),
  nombre: z.string(),
  categoria: z.enum(['Critico', 'Alto', 'EnRevision']),
  grupoCoip: z.string().nullish(),
  puedeImpedirVinculacion: z.boolean(),
})

/** E5-06 · Si se puede evaluar ahora: la primera vez o con una reevaluación autorizada */
export const estadoEvaluacionSchema = z.object({
  puedeEvaluar: z.boolean(),
  motivo: z.enum(['PRIMERA_EVALUACION', 'REEVALUACION_AUTORIZADA', 'REQUIERE_REEVALUACION']),
  idApertura: z.number().int().positive().nullable().optional(),
})
export type EstadoEvaluacion = z.infer<typeof estadoEvaluacionSchema>

export const reevaluacionSchema = z.object({
  motivo: z.string().trim().min(10, 'Explica el motivo (10 caracteres o más).').max(300, 'Usa hasta 300 caracteres.'),
})

export type RiesgoCreate = z.infer<typeof riesgoCreateSchema>
export type Riesgo = z.infer<typeof riesgoSchema>
export type RiesgoRegistrado = z.infer<typeof registradoSchema>
export type TipoAntecedente = z.infer<typeof tipoAntecedenteSchema>

export type ResultadoEvaluacionRiesgo =
  | { tipo: 'registrada'; evaluacion: RiesgoRegistrado }
  | { tipo: 'solicitud'; idSolicitud: number }

export const riesgoKey = (id: number) => ['clientes', 'riesgo', id] as const
/** Cuelga de riesgoKey: invalidar el historial también relee el estado */
export const estadoRiesgoKey = (id: number) => [...riesgoKey(id), 'estado'] as const
const endpoint = (id: number) => `/api/v1/clientes/${id}/evaluaciones-riesgo`

function validar<T extends z.ZodType>(schema: T, data: unknown, status: number): z.infer<T> {
  const resultado = schema.safeParse(data)
  if (!resultado.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return resultado.data
}

export async function listarRiesgos(id: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(endpoint(id), { signal })
  const lista = validar(z.array(riesgoSchema), data, status)
  if (lista.some((fila) => fila.idCliente !== id)) throw new ApiError('La evaluación recibida pertenece a otro cliente.', status, 'respuesta_invalida')
  return lista
}

export async function registrarEvaluacion(id: number, entrada: RiesgoCreate): Promise<ResultadoEvaluacionRiesgo> {
  const body = riesgoCreateSchema.parse(entrada)
  const { data, status } = await apiClient.post<unknown>(endpoint(id), body)
  if (status === 202) {
    const solicitud = validar(aceptadaSchema, data, status)
    return { tipo: 'solicitud', idSolicitud: solicitud.idSolicitud }
  }
  if (status !== 201) {
    throw new ApiError('Comprueba el historial antes de volver a registrar la evaluación.', status, 'respuesta_invalida')
  }
  const evaluacion = validar(registradoSchema, data, status)
  if (evaluacion.idCliente !== id) {
    throw new ApiError('Comprueba el historial antes de volver a registrar la evaluación.', status, 'respuesta_invalida')
  }
  return { tipo: 'registrada', evaluacion }
}


export async function consultarEstadoEvaluacion(id: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(`${endpoint(id)}/estado`, { signal })
  return validar(estadoEvaluacionSchema, data, status)
}

/** E5-06 · Pide reabrir la evaluación; la autoriza un supervisor o administrador (202) */
export async function solicitarReevaluacion(id: number, motivo: string) {
  const body = reevaluacionSchema.parse({ motivo })
  const { data, status } = await apiClient.post<unknown>(`${endpoint(id)}/reevaluaciones`, body)
  return validar(aceptadaSchema, data, status).idSolicitud
}

export async function listarTiposAntecedente(signal?: AbortSignal, incluirHistoricos = false) {
  const { data, status } = await apiClient.get<unknown>('/api/v1/catalogos/tipos-antecedente', {
    signal,
    ...(incluirHistoricos ? { params: { incluirHistoricos: true } } : {}),
  })
  return validar(z.array(tipoAntecedenteSchema), data, status)
}

/** Ver el historial por rol; registrar una evaluación exige clientes:riesgo */
export function accesoRiesgo(roles: readonly string[], permisos: readonly string[] = []) {
  const normalizados = roles.map((rol) => rol.trim().toUpperCase())
  return {
    registro: hasPermission(permisos, PERMISOS.clientesRiesgo),
    historial: normalizados.some((rol) => ['ASESOR', 'SUPERVISOR', 'ADMIN', 'AUDITOR'].includes(rol)),
  }
}

export function fechaRiesgoVisible(fecha: string, idioma: 'es' | 'en' = 'es') {
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(fecha)) return `${fecha.replace('T', ' ')} ${idioma === 'en' ? '(time zone not provided)' : '(sin zona informada)'}`
  return `${new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' }).format(new Date(fecha))} (Ecuador)`
}

/** Formatea la validez de la evaluación vigente: "Vigente hasta dd/mm/aaaa" o "Vencida" */
export function validezEvaluacion(vigenteHasta: string | null | undefined, fechaReferencia: Date = new Date()): string | null {
  if (!vigenteHasta) return null
  const partes = vigenteHasta.slice(0, 10).split('-')
  if (partes.length !== 3) return null
  const [año, mes, dia] = partes
  const fechaFin = new Date(Number(año), Number(mes) - 1, Number(dia), 23, 59, 59, 999)
  if (fechaReferencia.getTime() > fechaFin.getTime()) {
    return 'Vencida'
  }
  return `Vigente hasta ${dia}/${mes}/${año}`
}

/** Formatea una fecha YYYY-MM-DD en dd/mm/aaaa para columnas o "—" si es nula */
export function formatearFechaVigencia(fecha: string | null | undefined, idioma: 'es' | 'en' = 'es'): string {
  if (!fecha) return '—'
  const partes = fecha.slice(0, 10).split('-')
  if (partes.length !== 3) return fecha
  const [año, mes, dia] = partes
  if (idioma === 'en') {
    const calendario = new Date(fecha.slice(0, 10) + 'T00:00:00Z')
    if (!Number.isNaN(calendario.getTime())) {
      return new Intl.DateTimeFormat('en-US', {
        year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
      }).format(calendario)
    }
  }
  return `${dia}/${mes}/${año}`
}

/** Lo que significa el resultado calculado para el registro del cliente */
export function mensajeResultado(evaluacion: Pick<RiesgoRegistrado, 'resultadoEvaluacion' | 'estadoCliente'>) {
  switch (evaluacion.resultadoEvaluacion) {
    case 'Aprobado':
      return `Resultado: Aprobado. El cliente puede registrarse (estado ${evaluacion.estadoCliente}).`
    case 'Observado':
      return `Resultado: Observado. El cliente no puede registrarse por ahora (estado ${evaluacion.estadoCliente}).`
    case 'Rechazado':
      return `Resultado: Rechazado. El cliente no puede registrarse (estado ${evaluacion.estadoCliente}).`
  }
}
