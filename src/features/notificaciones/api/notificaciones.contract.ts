import { z } from 'zod'

/**
 * NOT-I01 · Historial de avisos.
 * - GET /api/v1/notificaciones/envios: paginado, con rango de fechas obligatorio (hora de Ecuador).
 * - GET /api/v1/notificaciones/envios/{idEnvio}: texto enviado e intentos; la consulta queda auditada.
 * El destino llega siempre enmascarado. La entidad sale de la sesión: nunca se envía.
 */
export const NOTIFICACIONES_ROLES: readonly string[] = ['ADMIN', 'SUPERVISOR', 'AUDITOR']

export const CANALES = ['SMS', 'CORREO', 'WHATSAPP', 'APP'] as const
export const ESTADOS_ENVIO = ['Pendiente', 'EnCurso', 'Entregado', 'Parcial', 'Fallido', 'Omitido'] as const
export type Canal = (typeof CANALES)[number]
export type EstadoEnvio = (typeof ESTADOS_ENVIO)[number]

export const envioSchema = z.object({
  idEnvio: z.number().int(),
  evento: z.string(),
  categoria: z.enum(['SEGURIDAD', 'OPERACION', 'INFORMATIVO', 'COBRANZA', 'COMERCIAL']),
  estado: z.enum(ESTADOS_ENVIO),
  motivoNoEnvio: z.string().nullable(),
  idCliente: z.number().int().nullable(),
  cliente: z.string().nullable(),
  idUsuario: z.number().int().nullable(),
  creadoUtc: z.string(),
  finUtc: z.string().nullable(),
})
export type Envio = z.infer<typeof envioSchema>

export const paginaEnviosSchema = z.object({
  items: z.array(envioSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
})

export const intentoSchema = z.object({
  canal: z.enum(CANALES),
  proveedor: z.string(),
  numero: z.number().int(),
  destino: z.string(),
  resultado: z.enum(['EnCurso', 'Entregado', 'Fallido']),
  detalle: z.string().nullable(),
  inicioUtc: z.string(),
  finUtc: z.string().nullable(),
})
export type Intento = z.infer<typeof intentoSchema>

export const detalleEnvioSchema = envioSchema.extend({
  remitente: z.string(),
  asunto: z.string(),
  texto: z.string(),
  versionPlantilla: z.string().nullable(),
  viasMinimas: z.number().int(),
  proximoUtc: z.string().nullable(),
  intentos: z.array(intentoSchema),
  /** Cada vez que el aviso no salió en su momento; se conserva aunque después se entregue. */
  /** NOT-I02 · Texto por canal cuando se usó una plantilla aprobada; si no, sale `texto`. */
  contenidos: z.array(z.object({ canal: z.enum(CANALES), asunto: z.string(), texto: z.string(), version: z.number().int().nullable() })).default([]),
  motivoSinPlantilla: z.string().nullable().default(null),
  aplazamientos: z.array(z.object({ motivo: z.string(), registradoUtc: z.string(), hastaUtc: z.string() })),
})

const MAXIMO_DIAS = 366
export const filtrosEnviosSchema = z
  .object({
    desde: z.string().min(1, 'Indica la fecha de inicio.'),
    hasta: z.string().min(1, 'Indica la fecha de fin.'),
    idCliente: z.string().trim().refine((v) => v === '' || (/^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2_147_483_647), 'El cliente es un número interno.'),
    evento: z.string().trim().refine((v) => v === '' || /^[A-Z0-9_]{1,40}$/.test(v), 'Usa solo mayúsculas, números y guion bajo.'),
    canal: z.enum(['', ...CANALES]),
    estado: z.enum(['', ...ESTADOS_ENVIO]),
  })
  .refine((d) => !d.desde || !d.hasta || d.hasta >= d.desde, { message: 'La fecha de fin no puede ser anterior a la de inicio.', path: ['hasta'] })
  .refine((d) => !d.desde || !d.hasta || Date.parse(d.hasta) - Date.parse(d.desde) <= MAXIMO_DIAS * 86_400_000, { message: 'Consulta como máximo un año.', path: ['hasta'] })
export type FiltrosEnvios = z.infer<typeof filtrosEnviosSchema>

export const clientesEncontradosSchema = z.object({
  items: z.array(
    z.object({
      idCliente: z.number().int(),
      identificacion: z.string(),
      nombres: z.string().nullish(),
      apellidos: z.string().nullish(),
      razonSocial: z.string().nullish(),
    }),
  ),
  total: z.number().int().nonnegative(),
})
export type ClienteEncontrado = z.infer<typeof clientesEncontradosSchema>['items'][number]
