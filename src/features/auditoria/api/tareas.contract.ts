import { z } from 'zod'

import { esquemaMotivo } from '@/shared/lib'

/** E8-08 · Roles con acceso al monitor de tareas del sistema */
export const TAREAS_ROLES: readonly string[] = ['ADMIN', 'AUDITOR']

/** Regla de validación del motivo para reejecución manual (5..300 caracteres) */
export const MOTIVO_TAREA = { obligatorio: true, minimo: 5, maximo: 300 } as const
export const esquemaMotivoTarea = esquemaMotivo(MOTIVO_TAREA)

export const ejecucionTareaSchema = z.object({
  idEjecucion: z.number().int(),
  codigo: z.string(),
  inicioUtc: z.string().nullable(),
  finUtc: z.string().nullable(),
  resultado: z.string().nullable(),
  procesados: z.number().int(),
  modificados: z.number().int(),
  codigoError: z.string().nullable(),
  /** Id del proveedor de identidad de quien la lanzó a mano; null = programada */
  ejecutadaPor: z.string().nullable(),
  motivo: z.string().nullable(),
  duracionMs: z.number().int().nullable(),
})
export type EjecucionTarea = z.infer<typeof ejecucionTareaSchema>

export const tareaSchema = z.object({
  codigo: z.string(),
  descripcion: z.string(),
  modulo: z.string(),
  programacion: z.string(),
  estado: z.string(),
  permiteManual: z.boolean(),
  ventanaEsperadaMin: z.number().int().nullable(),
  enCurso: z.boolean(),
  ultimaEjecucion: ejecucionTareaSchema.nullable(),
  /** Horario vigente (hora de Ecuador); null = la tarea no admite editar su horario */
  tipoHorario: z.enum(['intervalo', 'diaria', 'anual']).nullable().default(null),
  hora: z.string().nullable().default(null),
  intervaloSegundos: z.number().int().nullable().default(null),
})
export type TareaSistema = z.infer<typeof tareaSchema>
export const tareasSchema = z.array(tareaSchema)

export const paginaEjecucionesSchema = z.object({
  items: z.array(ejecucionTareaSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
})
export type PaginaEjecuciones = z.infer<typeof paginaEjecucionesSchema>

export const resultadoReejecucionSchema = z.object({
  codigo: z.string(),
  resultado: z.string(),
  procesados: z.number().int(),
  modificados: z.number().int(),
  errores: z.number().int(),
  ejecucion: ejecucionTareaSchema.nullable(),
})
export type ResultadoReejecucion = z.infer<typeof resultadoReejecucionSchema>

export const resultadoCambioEstadoSchema = z.object({
  codigo: z.string(),
  estado: z.enum(['A', 'I']),
  estadoAnterior: z.enum(['A', 'I']),
  critica: z.boolean(),
})
export type ResultadoCambioEstado = z.infer<typeof resultadoCambioEstadoSchema>

export const resultadoCambioHorarioSchema = z.object({
  codigo: z.string(),
  programacion: z.string(),
  hora: z.string().nullable(),
  intervaloSegundos: z.number().int().nullable(),
  critica: z.boolean(),
})
export type ResultadoCambioHorario = z.infer<typeof resultadoCambioHorarioSchema>
