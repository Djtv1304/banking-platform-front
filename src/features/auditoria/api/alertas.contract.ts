import { z } from 'zod'

import { eventoItemSchema } from '@/features/auditoria/api/auditoria.contract'

/** E8-09 · Solo ADMIN accede a alertas de seguridad y configuración de reglas. */
export const ALERTAS_ROLES: readonly string[] = ['ADMIN']

export const ESTADOS_ALERTA = ['Nueva', 'Revisada'] as const
export type EstadoAlerta = (typeof ESTADOS_ALERTA)[number]

export const AGRUPAR_POR_OPCIONES = ['Usuario', 'IP', 'Agencia', 'Ninguno'] as const
export type AgruparPorAlerta = (typeof AGRUPAR_POR_OPCIONES)[number]

export const ESTADOS_REGLA = ['A', 'I'] as const
export type EstadoReglaAlerta = (typeof ESTADOS_REGLA)[number]

/** Regla de validación de la nota de revisión (1..500 caracteres). */
export const NOTA_REVISION = { obligatorio: true, minimo: 1, maximo: 500, etiqueta: 'Nota de revisión' } as const
export const esquemaNotaRevision = z.object({
  nota: z
    .string()
    .trim()
    .min(1, 'Escribe una nota de revisión.')
    .max(500, 'Usa como máximo 500 caracteres.'),
})

export const alertaSchema = z.object({
  idAlerta: z.number().int(),
  codigoRegla: z.string(),
  nombreRegla: z.string().nullable(),
  valorGrupo: z.string(),
  inicioVentanaUtc: z.string(),
  finVentanaUtc: z.string(),
  primerEventoId: z.number().int(),
  ultimoEventoId: z.number().int(),
  cantidadEventos: z.number().int().nonnegative(),
  estado: z.enum(ESTADOS_ALERTA),
  revisadaPor: z.number().int().nullable(),
  nombreRevisor: z.string().nullable(),
  notaRevision: z.string().nullable(),
  fechaCreacionUtc: z.string(),
  fechaRevisionUtc: z.string().nullable(),
})
export type AlertaSeguridad = z.infer<typeof alertaSchema>

export const paginaAlertasSchema = z.object({
  items: z.array(alertaSchema),
  total: z.number().int().nonnegative(),
  nuevas: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
})
export type PaginaAlertas = z.infer<typeof paginaAlertasSchema>

export const detalleAlertaSchema = alertaSchema.extend({
  eventos: z.array(eventoItemSchema),
})
export type DetalleAlerta = z.infer<typeof detalleAlertaSchema>

export const reglaAlertaSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  descripcion: z.string(),
  codigoEvento: z.string(),
  filtroResultado: z.string().nullable(),
  filtroTexto: z.string().nullable(),
  cantidadMinima: z.number().int(),
  ventanaMinutos: z.number().int(),
  agruparPor: z.enum(AGRUPAR_POR_OPCIONES),
  estado: z.enum(ESTADOS_REGLA),
  fechaActualizacionUtc: z.string(),
})
export type ReglaAlerta = z.infer<typeof reglaAlertaSchema>
export const reglasAlertaSchema = z.array(reglaAlertaSchema)

export const actualizarReglaSchema = z.object({
  cantidadMinima: z.number().int('Debe ser un número entero.').min(1, 'Mínimo 1.').max(100_000, 'Máximo 100000.'),
  ventanaMinutos: z.number().int('Debe ser un número entero.').min(1, 'Mínimo 1 minuto.').max(43_200, 'Máximo 43200 minutos.'),
  agruparPor: z.enum(AGRUPAR_POR_OPCIONES),
  estado: z.enum(ESTADOS_REGLA),
})
export type ActualizarReglaInput = z.infer<typeof actualizarReglaSchema>

export const reglaAceptadaSchema = z.object({
  idSolicitud: z.number().int().positive(),
})
export type ReglaAceptada = z.infer<typeof reglaAceptadaSchema>
