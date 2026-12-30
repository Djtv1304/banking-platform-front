import { z } from 'zod'

export const estadoSolicitudSchema = z.enum(['Pendiente', 'Aprobada', 'Ejecutada', 'Rechazada', 'Cancelada', 'Fallida'])
const responsableSchema = z.object({ sujeto: z.string(), nombre: z.string().nullable(), idInterno: z.number().int().nullable() })
export const solicitudSchema = z.object({
  idSolicitud: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  codigoTransaccion: z.string(), tipoObjetivo: z.string(), idObjetivo: z.string(), idAgencia: z.string().nullable(),
  estado: estadoSolicitudSchema, fechaSolicitud: z.string(), solicitante: responsableSchema,
  resolutor: responsableSchema.nullable(), fechaResolucion: z.string().nullable(), comentario: z.string().nullable(), codigoError: z.string().nullable(),
  puedeAprobar: z.boolean(), puedeRechazar: z.boolean(), puedeCancelar: z.boolean(),
  // PAR-I06: solo llega cuando se decidió por un reemplazo temporal
  idEncargo: z.number().int().positive().nullish(),
  // Alta de usuario: de quién es, solo para quien puede decidirla
  persona: z.object({ nombre: z.string(), username: z.string(), email: z.string(), identificacion: z.string() }).nullish(),
})
export const detalleSchema = solicitudSchema.extend({
  delegante: responsableSchema.nullish(),
  antes: z.record(z.string(), z.unknown()), despues: z.record(z.string(), z.unknown()),
  eventos: z.array(z.object({ estadoAnterior: estadoSolicitudSchema.nullable(), estadoNuevo: estadoSolicitudSchema, responsable: responsableSchema.nullable(), comentario: z.string().nullable(), fechaEvento: z.string() })),
})
export const bandejaSchema = z.object({ items: z.array(solicitudSchema), total: z.number().int().nonnegative(), page: z.number().int().positive(), pageSize: z.number().int().positive(), pendientesParaMi: z.number().int().nonnegative(), diasResaltar: z.number().int().positive() })
export const accesosSchema = z.object({ puedeVer: z.boolean(), puedeSolicitar: z.boolean(), pendientesParaMi: z.number().int().nonnegative(), diasResaltar: z.number().int().positive() })
export const notificacionesSchema = z.object({ items: z.array(solicitudSchema), total: z.number().int().nonnegative() })
export const resultadoSchema = z.object({ idSolicitud: z.number().int().positive(), estado: estadoSolicitudSchema })
export const estadoResueltoSchema = estadoSolicitudSchema.exclude(['Pendiente', 'Aprobada'])
export type EstadoResuelto = z.infer<typeof estadoResueltoSchema>
export type BandejaNombre = 'pendientes' | 'mias' | 'resueltas' | 'aprobadas'
export type Solicitud = z.infer<typeof solicitudSchema>
export type DetalleSolicitud = z.infer<typeof detalleSchema>
export type Accion = 'aprobar' | 'rechazar' | 'cancelar' | 'revocar' | 'cerrar-fallida'
export interface SolicitudEntrada { codigoTransaccion: string; tipoObjetivo: string; idObjetivo: string; idAgencia: string | null; contenido: Record<string, unknown> }
export function comentarioObligatorio(accion: Accion, esCorte = false) {
  return accion === 'rechazar' || accion === 'revocar' || accion === 'cerrar-fallida' || (esCorte && accion === 'aprobar')
}

export const comentarioSchema = (accion: Accion, esCorte = false) => z.object({
  comentario: z.string().trim().max(300, 'El comentario admite hasta 300 caracteres.')
    .refine(s => !comentarioObligatorio(accion, esCorte) || s.length > 0,
      accion === 'rechazar' ? 'Escribe el motivo del rechazo.' : 'Escribe un comentario.'),
})

export const historialItemSchema = z.object({
  idSolicitud: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  codigoTransaccion: z.string(),
  tipoObjetivo: z.string(),
  idObjetivo: z.string(),
  idAgencia: z.string().nullable(),
  estado: estadoSolicitudSchema,
  solicitante: responsableSchema,
  aprobador: responsableSchema.nullable(),
  fechaSolicitud: z.string(),
  fechaResolucion: z.string().nullable(),
  antiguedadDias: z.number().int().nonnegative(),
  vencida: z.boolean(),
  resultadoEjecucion: z.string().nullable(),
  comentario: z.string().nullable(),
  codigoError: z.string().nullable(),
})

export const historialBusquedaSchema = z.object({
  items: z.array(historialItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  diasAlerta: z.number().int().nonnegative(),
})

export const indicadorOperacionSchema = z.object({
  codigoTransaccion: z.string(),
  total: z.number().int().nonnegative(),
  aprobadas: z.number().int().nonnegative(),
  rechazadas: z.number().int().nonnegative(),
  pendientes: z.number().int().nonnegative(),
  canceladas: z.number().int().nonnegative(),
})

export const indicadoresAprobacionSchema = z.object({
  anio: z.number().int(),
  mes: z.number().int().min(1).max(12),
  agencia: z.string().nullable(),
  total: z.number().int().nonnegative(),
  porOperacion: z.array(indicadorOperacionSchema),
  porcentajeAprobadas: z.number(),
  porcentajeRechazadas: z.number(),
  medianaResolucionHoras: z.number().nullable(),
  resueltasPorRelevo: z.number().int().nonnegative(),
})

export type EstadoSolicitud = z.infer<typeof estadoSolicitudSchema>
export type HistorialAprobacionItem = z.infer<typeof historialItemSchema>
export type HistorialAprobacionBusqueda = z.infer<typeof historialBusquedaSchema>
export type IndicadoresAprobacion = z.infer<typeof indicadoresAprobacionSchema>

export interface FiltrosHistorialBusqueda {
  estado?: EstadoSolicitud
  operacion?: string
  agencia?: string
  solicitante?: number
  aprobador?: number
  desde?: string
  hasta?: string
  page: number
  pageSize: number
}

export interface SolicitudIndicadoresAprobacion {
  anio: number
  mes: number
  agencia?: string
}
