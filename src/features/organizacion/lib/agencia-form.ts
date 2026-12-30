import { z } from 'zod'

import type { Message } from '@/shared/i18n/catalog'

import { toApiError, type ApiError } from '@/shared/api'
import type { AgenciaCreate, AgenciaDetalle, AgenciaUpdate, TipoAgencia } from '@/features/organizacion/api/agencias.contract'
import { TIPOS_AGENCIA, type AccionEstado } from '@/features/organizacion/lib/agencias'
import { restarDias } from '@/features/organizacion/lib/cierre'
import { detalleCampos } from '@/features/organizacion/lib/errores-campo'

export const MAX_LONGITUD_CODIGO_AGENCIA = 20

/*
 * Formulario de alta (ORG-01) y edición (ORG-02) de una agencia. Mismas reglas que `AgenciaCreate`
 * y `AgenciaUpdate` del backend. Los campos son texto; el esquema arma los valores del body y los
 * opcionales vacíos quedan en `undefined` (en el alta no se envían; en la edición, ver `payloadEdicion`).
 */

/** Sin caracteres de control: el texto termina en reportes y en la auditoría */
const sinControl = (valor: string) =>
  [...valor].every((caracter) => {
    const codigo = caracter.charCodeAt(0)
    return codigo > 0x1f && codigo !== 0x7f
  })

const opcional = (valido: (valor: string) => boolean, error: string) =>
  z
    .string()
    .trim()
    .refine((valor) => valor === '' || valido(valor), error)
    .transform((valor) => valor || undefined)

const texto = (max: number) => opcional(
  (valor) => valor.length <= max && sinControl(valor),
  `Usa ${max} caracteres como máximo, sin saltos de línea.`,
)

const fecha = opcional((valor) => /^\d{4}-\d{2}-\d{2}$/.test(valor), 'Ingresa una fecha válida.')

const camposAgencia = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Ingresa el código.')
    .max(MAX_LONGITUD_CODIGO_AGENCIA, `Usa ${MAX_LONGITUD_CODIGO_AGENCIA} caracteres como máximo.`)
    .regex(/^[A-Z0-9-]+$/, 'Usa solo letras, números y guiones.'),
  tipoAgencia: z
    .string()
    .refine((valor) => (TIPOS_AGENCIA as readonly string[]).includes(valor), 'Elige el tipo de agencia.')
    .transform((valor) => valor as TipoAgencia),
  /** '' = sin ciudad elegida */
  idCiudad: z
    .string()
    .refine((valor) => valor === '' || (/^\d+$/.test(valor) && Number(valor) >= 1 && Number(valor) <= 2_147_483_647), 'Elige una ciudad de la lista.')
    .transform((valor) => (valor ? Number(valor) : undefined)),
  telefono: opcional(
    (valor) => valor.length >= 6 && valor.length <= 15 && /^[+]?[0-9() -]+$/.test(valor) && valor.replace(/[^0-9]/g, '').length >= 6,
    'Usa al menos 6 dígitos, hasta 15 caracteres en total y + solo al inicio.',
  ),
  direccion: opcional(
    (valor) => valor.length <= 250 && sinControl(valor),
    'Usa 250 caracteres como máximo, sin saltos de línea.',
  ),
  codigoSeps: z
    .string()
    .trim()
    .toUpperCase()
    .refine((valor) => valor === '' || /^[A-Z0-9-]{1,20}$/.test(valor), 'Usa hasta 20 letras, números o guiones.')
    .transform((valor) => valor || undefined),
  responsable: texto(150),
  resolucionApertura: texto(100),
  fechaInformeAsambleaApertura: fecha,
  permisoFuncionamiento: texto(100),
  /** Solo se envía al cambiar el tipo de una oficina activa */
  motivo: texto(300),
})

/** La ciudad es obligatoria en el alta y en la edición (el back no admite quitarla) */
export const agenciaFormSchema = camposAgencia.superRefine((valor, ctx) => {
  if (valor.idCiudad === undefined) ctx.addIssue({ code: 'custom', path: ['idCiudad'], message: 'Elige la ciudad.' })
})

/** Catálogo completo, sin excluir agencias por ciudad o estado. */
export function existeMatriz(agencias: readonly { tipoAgencia: TipoAgencia }[]) {
  return agencias.some((agencia) => agencia.tipoAgencia === 'Matriz')
}

/** La propia Matriz conserva sus opciones; otra oficina no puede ser una segunda Matriz. */
export function sinOpcionMatriz(
  agencias: readonly { tipoAgencia: TipoAgencia }[],
  tipoActual?: TipoAgencia,
) {
  return tipoActual !== 'Matriz' && existeMatriz(agencias)
}

export function esquemaTipoAgencia(sinMatriz: boolean) {
  return agenciaFormSchema.superRefine((valor, ctx) => {
    if (sinMatriz && valor.tipoAgencia === 'Matriz') {
      ctx.addIssue({ code: 'custom', path: ['tipoAgencia'], message: 'Ya existe una Matriz. Elige otro tipo.' })
    }
  })
}

export type AgenciaFormInput = z.input<typeof camposAgencia>
export type AgenciaFormData = z.output<typeof camposAgencia>
export type CampoAgencia = keyof AgenciaFormInput

export const VALORES_NUEVA: AgenciaFormInput = {
  codigo: '',
  tipoAgencia: '',
  idCiudad: '',
  telefono: '',
  direccion: '',
  codigoSeps: '',
  responsable: '',
  resolucionApertura: '',
  fechaInformeAsambleaApertura: '',
  permisoFuncionamiento: '',
  motivo: '',
}

/** ORG-02 · Se precarga lo que devuelve GET /agencias/{id}; el ID no se edita */
export const valoresEdicion = (agencia: AgenciaDetalle): AgenciaFormInput => ({
  codigo: agencia.codigo,
  tipoAgencia: agencia.tipoAgencia,
  idCiudad: String(agencia.idCiudad),
  telefono: agencia.telefono ?? '',
  direccion: agencia.direccion ?? '',
  codigoSeps: agencia.codigoSeps ?? '',
  responsable: agencia.responsable ?? '',
  resolucionApertura: agencia.resolucionApertura ?? '',
  fechaInformeAsambleaApertura: agencia.fechaInformeAsambleaApertura ?? '',
  permisoFuncionamiento: agencia.permisoFuncionamiento ?? '',
  motivo: '',
})

/** Quita las claves `undefined` para que el body lleve solo lo que se define */
const sinVacios = <T extends object>(objeto: T) =>
  Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined)) as T

/** ORG-01 · El esquema ya garantizó la ciudad */
export function payloadCrear(datos: AgenciaFormData): AgenciaCreate {
  return sinVacios({
    codigo: datos.codigo,
    tipoAgencia: datos.tipoAgencia,
    idCiudad: datos.idCiudad ?? 0,
    telefono: datos.telefono,
    direccion: datos.direccion,
    codigoSeps: datos.codigoSeps,
    responsable: datos.responsable,
    resolucionApertura: datos.resolucionApertura,
    fechaInformeAsambleaApertura: datos.fechaInformeAsambleaApertura,
    permisoFuncionamiento: datos.permisoFuncionamiento,
  })
}

/** Opcional que cambió: el texto nuevo, o `null` si se vació (el back lo borra) */
const opcionalCambiado = (inicial: string, nuevo: string | undefined) =>
  (nuevo ?? '') === inicial.trim() ? undefined : (nuevo ?? null)

/**
 * ORG-02 · Solo los campos que cambiaron frente a lo que se precargó. Objeto vacío = no hay nada
 * que enviar. Teléfono o dirección vaciados van como `null`; los obligatorios nunca.
 */
export function payloadEdicion(inicial: AgenciaFormInput, datos: AgenciaFormData): AgenciaUpdate {
  return sinVacios({
    codigo: datos.codigo !== inicial.codigo ? datos.codigo : undefined,
    tipoAgencia: datos.tipoAgencia !== inicial.tipoAgencia ? datos.tipoAgencia : undefined,
    idCiudad: datos.idCiudad !== Number(inicial.idCiudad) ? datos.idCiudad : undefined,
    telefono: opcionalCambiado(inicial.telefono, datos.telefono),
    direccion: opcionalCambiado(inicial.direccion, datos.direccion),
    codigoSeps: opcionalCambiado(inicial.codigoSeps, datos.codigoSeps),
    responsable: opcionalCambiado(inicial.responsable, datos.responsable),
    resolucionApertura: opcionalCambiado(inicial.resolucionApertura, datos.resolucionApertura),
    fechaInformeAsambleaApertura: opcionalCambiado(inicial.fechaInformeAsambleaApertura, datos.fechaInformeAsambleaApertura),
    permisoFuncionamiento: opcionalCambiado(inicial.permisoFuncionamiento, datos.permisoFuncionamiento),
  })
}

/** Errores propios de la edición de una oficina activa, antes de enviar (el backend los repite) */
export function problemaOficinaActiva(body: AgenciaUpdate, motivo: string | undefined): Message | null {
  if (body.resolucionApertura === null || body.permisoFuncionamiento === null) return 'Una oficina activa conserva su resolución y su permiso.'
  if (body.tipoAgencia === undefined) return null
  if (Object.keys(body).length > 1) return 'Cambia el tipo por separado: guarda primero los demás datos.'
  return motivo ? null : 'Indica el motivo del cambio de tipo.'
}

/** Motivo del cambio de estado: queda en la auditoría */
export const motivoFormSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, 'Escribe el motivo.')
    .max(300, 'Usa 300 caracteres como máximo.')
    .refine(sinControl, 'Escribe el motivo en una sola línea.'),
})

export type MotivoFormInput = z.input<typeof motivoFormSchema>
export type MotivoFormData = z.output<typeof motivoFormSchema>

/** `hoy` es la fecha de Ecuador: el aviso de una suspensión se publica al menos 5 días antes */
export function cambioEstadoAgenciaFormSchema(accion: AccionEstado, hoy = '') {
  return motivoFormSchema.extend({
    confirmacion: z.string().refine(
      (valor) => accion !== 'eliminar' || valor === 'ELIMINAR',
      'Escribe ELIMINAR exactamente.',
    ),
    fechaAviso: z.string(),
    dispuestoPorControl: z.boolean(),
  }).superRefine((v, ctx) => {
    if (accion !== 'desactivar' || v.dispuestoPorControl) return
    const error = (message: string) => ctx.addIssue({ code: 'custom', path: ['fechaAviso'], message })
    if (!v.fechaAviso) error('Registra la fecha del aviso a la Superintendencia y al público.')
    else if (v.fechaAviso > restarDias(hoy, 5)) error('El aviso a la Superintendencia y al público exige 5 días de anticipación.')
  })
}

/*
 * Errores de ORG-01/ORG-02 por `code`. Los que no están aquí (MATRIZ_NO_DESACTIVABLE,
 * AGENCIA_CON_OPERACION, que lista lo que sigue activo, y los demás) muestran el mensaje del backend.
 */
const MENSAJES: Record<string, string> = {
  AGENCIA_YA_EXISTE: 'No se pudo asignar el ID de la agencia. Solicita que revisen la numeración del sistema.',
  CODIGO_DUPLICADO: 'Ya existe una agencia con ese código.',
  MATRIZ_YA_EXISTE: 'Ya existe una agencia Matriz: solo puede haber una.',
  CIUDAD_NO_ENCONTRADA: 'La ciudad elegida no existe en el catálogo.',
  AGENCIA_NO_ENCONTRADA: 'La agencia ya no existe. Recarga la lista.',
  TRANSICION_INVALIDA: 'Ese cambio de estado no está permitido para esta agencia.',
  CAMBIO_MATRIZ_NO_PERMITIDO: 'La agencia Matriz no puede pasar a Sucursal.',
  DATOS_INVALIDOS: 'Revisa los datos: hay valores que no son válidos.',
  AGENCIA_SIN_AUTORIZACION: 'Registra la resolución del Consejo y el permiso de funcionamiento antes de activar la oficina.',
  AUTORIZACION_NO_SE_BORRA: 'Una oficina activa conserva su resolución y su permiso.',
  CAMBIO_TIPO_CON_EDICION: 'Cambia el tipo por separado: guarda primero los demás datos.',
  MOTIVO_REQUERIDO: 'Indica el motivo del cambio de tipo.',
  AGENCIA_CON_CUENTAS: 'Reasigna las cuentas de la oficina antes de cerrarla.',
  DESTINO_INVALIDO: 'Elige otra oficina de destino.',
  AGENCIA_NO_ACTIVA: 'La oficina de destino debe estar activa.',
  NADA_QUE_REASIGNAR: 'La oficina no tiene cuentas ni créditos por reasignar.',
  PLANTILLA_NO_DEFINIDA: 'Contabilidad debe aprobar la plantilla ORG_TRASPASO_OFICINA antes de reasignar.',
  FECHA_CIERRE_FUTURA: 'Solicita el cierre en la fecha en que la oficina deja de atender.',
  AVISO_CIERRE_REQUERIDO: 'El aviso a la Superintendencia y al público exige 5 días de anticipación.',
  AVISO_SUSPENSION_REQUERIDO: 'El aviso a la Superintendencia y al público exige 5 días de anticipación.',
  ACTIVIDAD_INVALIDA: 'Alguna transacción o producto de la matriz no existe.',
  OPERACION_NO_AUTORIZADA: 'La cooperativa no tiene autorizada esta operación.',
  ASIGNACIONES_CAJA_OCUPADAS: 'Hay otra modificación de asignaciones en curso. Espera un momento y vuelve a intentarlo.',
}

export function mensajeErrorAgencia(error: ApiError) {
  if (error.status === 403) return 'No tienes permiso para administrar agencias.'
  return MENSAJES[error.code] ?? error.message
}

export function mensajeErrorAgenciaLocalizado(error: ApiError, traducir: (s: string) => string) {
  // El servidor responde así cuando la oficina no está en el alcance de la sesión
  if (error.code === 'SOLICITUD_NO_ENCONTRADA') return traducir('Tu usuario no tiene acceso a esta oficina. Cambia tu agencia de trabajo o pídelo a un administrador de toda la cooperativa.')
  const campos = detalleCampos(error, traducir)
  if (campos) return campos
  return error.status === 403 || Object.hasOwn(MENSAJES, error.code) ? traducir(mensajeErrorAgencia(error)) : error.message
}

/** Campo del formulario al que apunta un error del backend, para mostrarlo junto a él */
const CAMPO_DEL_ERROR: Record<string, CampoAgencia> = {
  CODIGO_DUPLICADO: 'codigo',
  MATRIZ_YA_EXISTE: 'tipoAgencia',
  CAMBIO_MATRIZ_NO_PERMITIDO: 'tipoAgencia',
  CIUDAD_NO_ENCONTRADA: 'idCiudad',
}

export const campoDelError = (error: ApiError): CampoAgencia | null => CAMPO_DEL_ERROR[error.code] ?? null

const DESACTUALIZADA = 'La oficina cambió desde que se pidió la solicitud (datos, cuentas o créditos). Recházala o cancélala y pide una nueva.'

/** Fallo registrado en una solicitud de oficina ya resuelta o por aplicar */
export function mensajeCodigoOficina(codigo: string | null) {
  if (codigo === 'SOLICITUD_DESACTUALIZADA') return DESACTUALIZADA
  return codigo ? MENSAJES[codigo] : undefined
}

/** Rechazo del backend al aprobar o rechazar una solicitud de oficina */
export function mensajeOficina(error: unknown) {
  const api = toApiError(error)
  return mensajeCodigoOficina(api.code) ?? mensajeErrorAgencia(api)
}
