import { z } from 'zod'

/**
 * NOT-I04 · Alertas de gestión y sus reglas (/api/v1/notificaciones).
 * - Cada persona consulta lo suyo y lo de los cargos que ocupa hoy; ADMIN y SUPERVISOR, todo.
 * - `acciones` dice qué puede hacer quien consulta: la pantalla no lo deduce.
 * - Cambiar una regla solo crea una solicitud; rige cuando otra persona la aprueba.
 * La entidad sale de la sesión: nunca se envía.
 */
export const ROLES_TODAS: readonly string[] = ['ADMIN', 'SUPERVISOR']
export const ROLES_EDITAR_REGLAS: readonly string[] = ['ADMIN']

export const CODIGOS_REGLA = ['SALDO_NEGATIVO', 'SALDO_BOVEDA_BAJO', 'LIMITE_SUPERADO', 'EXCEPCION_VENCIDA', 'POLIZA_POR_CADUCAR', 'CALENDARIO_POR_VENCER'] as const
export type CodigoRegla = (typeof CODIGOS_REGLA)[number]

export const ESTADOS_ALERTA_GESTION = ['Pendiente', 'EnAtencion', 'Atendida'] as const
export type EstadoAlertaGestion = (typeof ESTADOS_ALERTA_GESTION)[number]

const unidadSchema = z.enum(['USD', 'PORCENTAJE', 'DIAS'])
export type Unidad = z.infer<typeof unidadSchema>

const MAX_ID = 2_147_483_647
export const COMENTARIO_MAXIMO = 500
export const FRECUENCIA_MINIMA = 5
export const FRECUENCIA_MAXIMA = 10_080

export const alertaGestionSchema = z.object({
  idAlerta: z.number().int(),
  version: z.number().int(),
  codigoRegla: z.string(),
  nombreRegla: z.string(),
  referencia: z.string(),
  descripcion: z.string(),
  valorObservado: z.number(),
  umbralAplicado: z.number(),
  unidad: unidadSchema,
  idUsuarioResponsable: z.number().int().nullable(),
  idCargoResponsable: z.number().int().nullable(),
  nombreResponsable: z.string().nullable(),
  estado: z.enum(ESTADOS_ALERTA_GESTION),
  vigente: z.boolean(),
  creadaUtc: z.string(),
})
export type AlertaGestion = z.infer<typeof alertaGestionSchema>

export const paginaAlertasGestionSchema = z.object({
  items: z.array(alertaGestionSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
})

const cambioSchema = z.object({
  accion: z.enum(['Tomada', 'Atendida', 'Reasignada']),
  nombreUsuario: z.string().nullable(),
  fechaUtc: z.string(),
  comentario: z.string().nullable(),
  responsableAnterior: z.string().nullable(),
  responsableNuevo: z.string().nullable(),
})
export type CambioAlerta = z.infer<typeof cambioSchema>

export const detalleAlertaGestionSchema = alertaGestionSchema.extend({
  acciones: z.array(z.enum(['tomar', 'atender', 'reasignar'])),
  historial: z.array(cambioSchema),
})
export type DetalleAlertaGestion = z.infer<typeof detalleAlertaGestionSchema>

export const pendientesSchema = z.object({ total: z.number().int().nonnegative() })

/** Una persona o un cargo: nunca los dos */
export const responsableSchema = z.object({
  tipo: z.enum(['usuario', 'cargo']),
  id: z.number().int().positive().max(MAX_ID),
  nombre: z.string(),
})
export type Responsable = z.infer<typeof responsableSchema>

export const reglaGestionSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  unidad: unidadSchema,
  umbral: z.number(),
  umbralMinimo: z.number(),
  umbralMaximo: z.number(),
  frecuenciaMinutos: z.number().int(),
  idUsuarioResponsable: z.number().int().nullable(),
  idCargoResponsable: z.number().int().nullable(),
  nombreResponsable: z.string().nullable(),
  activa: z.boolean(),
  conFuente: z.boolean(),
  ultimaEvaluacionUtc: z.string().nullable(),
})
export type ReglaGestion = z.infer<typeof reglaGestionSchema>

export type AccionAlerta =
  | { accion: 'tomar'; version: number }
  | { accion: 'atender'; version: number; comentario: string }
  | { accion: 'reasignar'; version: number; responsable: Pick<Responsable, 'tipo' | 'id'>; comentario: string }

export interface EntradaRegla {
  umbral: number
  frecuenciaMinutos: number
  responsable: Pick<Responsable, 'tipo' | 'id'> | null
  activa: boolean
}
