import { z } from 'zod'

import { CANALES } from '@/features/notificaciones/api/notificaciones.contract'

/**
 * NOT-I02 · Plantillas de avisos y preferencias del cliente.
 * Las plantillas valen para toda la entidad: exigen la agencia matriz. La entidad sale de la sesión: nunca se envía.
 */
export const PLANTILLAS_AVISOS_ROLES: readonly string[] = ['ADMIN', 'SUPERVISOR', 'AUDITOR']
export const EDITA_PLANTILLAS_ROLES: readonly string[] = ['ADMIN', 'SUPERVISOR']
export const PREFERENCIAS_AVISOS_ROLES: readonly string[] = ['ASESOR', 'SUPERVISOR', 'ADMIN']

export const TIPOS_CLIENTE = ['TODOS', 'NATURAL', 'JURIDICO'] as const
export type TipoCliente = (typeof TIPOS_CLIENTE)[number]
const canal = z.enum(CANALES)
const estadoVersion = z.enum(['Borrador', 'EnAprobacion', 'Aprobada', 'Descartada'])
export type EstadoVersion = z.infer<typeof estadoVersion>

export const catalogoSchema = z.object({
  eventos: z.array(z.object({
    codigo: z.string(),
    nombre: z.string(),
    categoria: z.enum(['SEGURIDAD', 'OPERACION', 'INFORMATIVO', 'COBRANZA', 'COMERCIAL']),
    obligatorio: z.boolean(),
    variables: z.array(z.object({ nombre: z.string(), descripcion: z.string(), ejemplo: z.string() })),
  })),
  canales: z.array(canal),
  tiposCliente: z.array(z.enum(TIPOS_CLIENTE)),
  maxSms: z.number().int(),
  maxAdjuntos: z.number().int(),
})
export type Catalogo = z.infer<typeof catalogoSchema>
export type EventoAviso = Catalogo['eventos'][number]

export const plantillaSchema = z.object({
  idPlantilla: z.number().int(),
  evento: z.string(),
  canal,
  tipoCliente: z.enum(TIPOS_CLIENTE),
  versionVigente: z.number().int().nullable(),
  versionAbierta: z.number().int().nullable(),
  estadoAbierta: estadoVersion.nullable(),
})
export type Plantilla = z.infer<typeof plantillaSchema>

const versionSchema = z.object({
  idVersion: z.number().int(),
  numero: z.number().int(),
  estado: estadoVersion,
  vigente: z.boolean(),
  asunto: z.string(),
  cuerpo: z.string(),
  vigenciaDesde: z.string().nullable(),
  vigenciaHasta: z.string().nullable(),
  inicioUtc: z.string().nullable(),
  finUtc: z.string().nullable(),
  motivoRechazo: z.string().nullable(),
  creadoPor: z.string(),
  creadoUtc: z.string(),
  aprobadoPor: z.string().nullable(),
  aprobadoUtc: z.string().nullable(),
  esPropia: z.boolean(),
  adjuntos: z.array(z.object({ idAdjunto: z.number().int(), nombre: z.string(), tamano: z.number().int() })),
})
export type Version = z.infer<typeof versionSchema>
export const plantillaDetalleSchema = plantillaSchema.extend({
  versiones: z.array(versionSchema),
  /** Con qué número pedir las versiones anteriores. Falta si el servidor aún no pagina. */
  antesDe: z.number().int().nullish(),
})
export type PlantillaDetalle = z.infer<typeof plantillaDetalleSchema>

export const vistaPreviaSchema = z.object({ asunto: z.string(), cuerpo: z.string(), observaciones: z.array(z.string()) })

export const textoSchema = z
  .object({
    asunto: z.string().trim().min(1, 'Escribe el asunto.').max(150, 'Usa como máximo 150 caracteres.'),
    cuerpo: z.string().trim().min(1, 'Escribe el texto del aviso.').max(2000, 'Usa como máximo 2000 caracteres.'),
    vigenciaDesde: z.string(),
    vigenciaHasta: z.string(),
  })
  .refine((d) => !d.vigenciaDesde || !d.vigenciaHasta || d.vigenciaHasta >= d.vigenciaDesde, {
    message: 'La fecha de fin no puede ser anterior a la de inicio.',
    path: ['vigenciaHasta'],
  })
export type TextoPlantilla = z.infer<typeof textoSchema>
export interface Combinacion { evento: string; canal: (typeof CANALES)[number]; tipoCliente: TipoCliente }

// --- Preferencias del cliente ---

export const ACCIONES = ['ALTA', 'CONFIRMACION', 'BAJA', 'OPOSICION'] as const
export const MEDIOS = ['OFICINA', 'TELEFONO', 'CORREO', 'APP', 'WHATSAPP', 'SMS'] as const
export const OTORGANTES = ['TITULAR', 'REPRESENTANTE'] as const
const tipoEnvio = z.enum(['INFORMATIVO', 'COMERCIAL'])
const accion = z.enum(ACCIONES)
export type TipoEnvio = z.infer<typeof tipoEnvio>
export type AccionSuscripcion = z.infer<typeof accion>
export type Medio = (typeof MEDIOS)[number]
export type Otorgante = (typeof OTORGANTES)[number]

export const preferenciasSchema = z.object({
  idCliente: z.number().int(),
  cliente: z.string(),
  canales: z.array(canal),
  horaDesde: z.string().nullable(),
  horaHasta: z.string().nullable(),
  montoMinimo: z.number().nullable(),
  // Opaca. Se devuelve al guardar; un servidor anterior no la envía
  version: z.string().optional(),
  suscripciones: z.array(z.object({ tipo: tipoEnvio, activa: z.boolean(), ultimaAccion: accion.nullable(), acciones: z.array(accion) })),
  historial: z.array(z.object({ tipo: tipoEnvio, accion, medio: z.enum(MEDIOS), referencia: z.string().nullable(), versionTexto: z.string().nullable(), otorgante: z.enum(OTORGANTES).nullable(), registradoUtc: z.string() })),
  obligatorios: z.array(z.object({ evento: z.string(), nombre: z.string() })),
})
export type Preferencias = z.infer<typeof preferenciasSchema>

export interface EdicionPreferencias { canales: (typeof CANALES)[number][]; horaDesde: string | null; horaHasta: string | null; montoMinimo: number | null; version?: string }
export interface NuevaSuscripcion { tipo: TipoEnvio; accion: AccionSuscripcion; medio: Medio; referencia: string | null; versionTexto: string | null; otorgante: Otorgante | null }

export const simulacionSchema = z.object({
  seEnvia: z.boolean(),
  obligatorio: z.boolean(),
  motivo: z.string().nullable(),
  canales: z.array(canal),
  proximoUtc: z.string().nullable(),
})
