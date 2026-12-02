import type { z } from 'zod'

import { ApiError, apiClient, toApiError } from '@/shared/api'
import {
  abrirJornadaSchema,
  autorizadorDotacionSchema,
  bovedaDotacionSchema,
  CAJA_ENDPOINTS,
  cajaFisicaSchema,
  dotacionSchema,
  jornadaSchema,
  paginaJornadasSchema,
  paginaMovimientosCajaSchema,
  rechazarDotacionSchema,
  solicitarDotacionSchema,
  solicitudDotacionSchema,
  type AbrirJornada,
  type SolicitarDotacion,
} from '@/features/caja/api/caja.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'
const SIN_CONFIRMAR = 'sin_confirmar'

function validar<T extends z.ZodType>(schema: T, data: unknown, status: number): z.infer<T> {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

/** CAJ-01 · Ventanillas activas de la agencia del cajero (el backend aplica el alcance de agencia) */
export async function listarCajasFisicas(signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.cajasFisicas, { params: { activa: 'true' }, signal })
  return validar(cajaFisicaSchema.array(), data, status)
}

/** CAJ-04 · Jornada abierta del cajero; `null` si no tiene (404 SIN_JORNADA_ABIERTA) */
export async function obtenerJornadaActual(signal?: AbortSignal) {
  try {
    const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.jornadaActual, { signal })
    return validar(jornadaSchema, data, status)
  } catch (error) {
    const e = toApiError(error)
    if (e.status === 404 && e.code === 'SIN_JORNADA_ABIERTA') return null
    throw error
  }
}

/** CAJ-08 · Dotaciones recibidas en la jornada */
export async function listarDotaciones(idJornada: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.dotaciones(idJornada), { signal })
  return validar(dotacionSchema.array(), data, status)
}

/** CAJ-12 · Últimos movimientos de la jornada, del más reciente al más antiguo */
export async function listarUltimosMovimientos(idJornada: number, pageSize: number, signal?: AbortSignal) {
  const params = { page: '1', pageSize: String(pageSize), sort: 'fechaHora,desc' }
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.movimientos(idJornada), { params, signal })
  return validar(paginaMovimientosCajaSchema, data, status)
}

/**
 * CAJ-03 · Nunca se reintenta solo: una respuesta perdida no prueba que la jornada no se haya abierto.
 * Sin `observacion` no se envía la clave (el backend rechaza campos vacíos o desconocidos).
 */
export async function abrirJornada(apertura: AbrirJornada) {
  const body = abrirJornadaSchema.parse(apertura)
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.jornadas, body)
  const result = jornadaSchema.safeParse(data)
  if (status !== 201 || !result.success || result.data.idCajaFisica !== apertura.idCajaFisica) {
    throw new ApiError('No pudimos confirmar la apertura de la jornada.', status, SIN_CONFIRMAR)
  }
  return result.data
}

/** BOV-01 · Bóvedas de la agencia de la jornada, con las piezas que tienen hoy */
export async function listarBovedasAgencia(idAgencia: string, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.bovedas, { params: { idAgencia }, signal })
  return validar(bovedaDotacionSchema.array(), data, status)
}

/** Supervisores activos de la agencia que pueden confirmar la dotación (el backend excluye al cajero) */
export async function listarAutorizadoresDotacion(idJornada: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.autorizadoresDotacion(idJornada), { signal })
  return validar(autorizadorDotacionSchema.array(), data, status)
}

/** Solicitudes de dotación de la jornada, de la más reciente a la más antigua */
export async function listarSolicitudesDotacion(idJornada: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.solicitudesDotacion(idJornada), { signal })
  return validar(solicitudDotacionSchema.array(), data, status)
}

/**
 * El cajero pide la dotación; el efectivo no se mueve hasta que el supervisor la confirma. Con la misma
 * `clave` un reintento devuelve la misma solicitud en vez de crear otra.
 */
export async function solicitarDotacion(idJornada: number, solicitud: SolicitarDotacion, clave: string) {
  const body = solicitarDotacionSchema.parse(solicitud)
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.solicitudesDotacion(idJornada), body, {
    headers: { 'Idempotency-Key': clave },
  })
  const result = solicitudDotacionSchema.safeParse(data)
  if (status >= 300 || !result.success) throw new ApiError('No pudimos confirmar el envío de la solicitud.', status, SIN_CONFIRMAR)
  return result.data
}

/** Cuántas jornadas abiertas revisa el supervisor (una por ventanilla de la agencia) */
export const JORNADAS_ABIERTAS_MAXIMAS = 100

/** CAJ-02 · Jornadas abiertas de la agencia del supervisor (el backend aplica el alcance de agencia) */
export async function listarJornadasAbiertas(signal?: AbortSignal) {
  const params = { estado: 'ABIERTA', pageSize: String(JORNADAS_ABIERTAS_MAXIMAS) }
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.jornadas, { params, signal })
  return validar(paginaJornadasSchema, data, status)
}

/**
 * El supervisor confirma que entregó el efectivo: recién aquí sale de la bóveda y entra a la ventanilla.
 * Repetirla no mueve el efectivo dos veces (el backend responde 200 con la misma dotación).
 */
export async function confirmarDotacion(idSolicitud: number) {
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.confirmarDotacion(idSolicitud))
  const result = dotacionSchema.safeParse(data)
  if (status >= 300 || !result.success) throw new ApiError('No pudimos confirmar la entrega.', status, SIN_CONFIRMAR)
  return result.data
}

export async function rechazarDotacion(idSolicitud: number, motivo: string) {
  const body = rechazarDotacionSchema.parse({ motivo })
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.rechazarDotacion(idSolicitud), body)
  const result = solicitudDotacionSchema.safeParse(data)
  if (status >= 300 || !result.success) throw new ApiError('No pudimos confirmar el rechazo.', status, SIN_CONFIRMAR)
  return result.data
}

/** Sin respuesta clara (red, 5xx o una respuesta que no se pudo leer): no se sabe si la jornada quedó abierta */
export function operacionSinConfirmar(error: unknown) {
  const e = toApiError(error)
  return e.status === null || e.status >= 500 || e.code === SIN_CONFIRMAR
}

/** Códigos de negocio de la jornada (CAJ-03 a CAJ-12) con un texto que dice qué hacer */
const MENSAJES_CODIGO: Record<string, string> = {
  CAJA_EN_USO: 'Esa ventanilla ya tiene una jornada abierta. Elige otra ventanilla libre.',
  CAJA_INACTIVA: 'Esa ventanilla está inactiva. Elige otra o pide a tu supervisor que la active.',
  CAJA_FISICA_NO_ENCONTRADA: 'La ventanilla elegida ya no existe. Actualiza la lista y elige otra.',
  CAJERO_YA_TIENE_JORNADA_ABIERTA: 'Ya tienes una jornada abierta. Actualiza la pantalla para verla.',
  CAJERO_NO_ASIGNADO_A_AGENCIA: 'No tienes asignación vigente en la agencia de esa ventanilla. Pide a tu supervisor que te asigne.',
  SIN_JORNADA_ABIERTA: 'No tienes una jornada abierta.',
  JORNADA_NO_ENCONTRADA: 'No encontramos la jornada. Puede que ya no exista o que no sea tuya.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario todavía no está habilitado para operar en caja. Pide a quien administra los accesos que lo vincule.',
  USUARIO_NO_REGISTRADO: 'Tu usuario todavía no está registrado en la cooperativa. Pide a quien administra los accesos que lo habilite.',
  AGENCIA_NO_ASIGNADA: 'No tienes una agencia asignada. Pide a tu supervisor que te asigne a una.',
  SIN_ACCESO_AGENCIA: 'No tienes acceso a la agencia de esa ventanilla. Pide a tu supervisor que revise tu asignación.',
  CONTEXTO_AGENCIA_DESACTUALIZADO: 'Cambió tu agencia de trabajo. Recarga la pantalla y vuelve a intentarlo.',
  // Dotación en dos pasos (E7-02)
  JORNADA_NO_ABIERTA: 'Tu jornada ya no está abierta. Actualiza la pantalla.',
  AUTORIZADOR_NO_VALIDO: 'Ese supervisor no puede confirmar tu dotación. Actualiza la lista y elige otro.',
  BOVEDA_NO_ENCONTRADA: 'La bóveda elegida ya no existe. Actualiza la lista y elige otra.',
  BOVEDA_OTRA_AGENCIA: 'Esa bóveda es de otra agencia. Elige una de tu agencia.',
  BOVEDA_NO_ACTIVA: 'Esa bóveda no está activa. Elige otra o avisa a tu supervisor.',
  DENOMINACION_NO_DISPONIBLE: 'Alguna denominación ya no está disponible. Cierra, vuelve a abrir y revisa las piezas.',
  MONTO_DOTACION_INVALIDO: 'El monto de la dotación no es válido. Revisa las piezas.',
  IDEMPOTENCIA_CONFLICTO: 'Esta solicitud cambió mientras se enviaba. Revisa las piezas y vuelve a enviarla.',
  AUTORIZADOR_NO_ASIGNADO: 'Esta solicitud la debe resolver el supervisor que eligió el cajero.',
  DOBLE_CUSTODIA: 'No puedes resolver una solicitud de tu propia jornada: la confirma otro supervisor.',
  SOLICITUD_DOTACION_NO_ENCONTRADA: 'No encontramos la solicitud. Actualiza la lista.',
  SOLICITUD_DOTACION_RESUELTA: 'Esta solicitud ya fue resuelta. Actualiza la lista.',
  SOLICITUD_DOTACION_DESACTUALIZADA: 'La solicitud ya no coincide con la bóveda o las denominaciones. Pide al cajero que la vuelva a hacer.',
  SOLICITUD_DOTACION_CADUCADA: 'La solicitud es de otro día contable y ya no se puede confirmar. Pide al cajero que haga una nueva.',
  LIMITE_EFECTIVO_CAJA_EXCEDIDO: 'Con esta dotación la ventanilla pasaría su límite de efectivo. Recházala o pide al cajero un monto menor.',
}

const SIN_CONFIRMAR_JORNADA = 'No pudimos confirmar si la jornada quedó abierta. Actualiza la pantalla y revisa antes de volver a intentarlo.'

/**
 * Mensaje de un error de la ventanilla. `que` completa «Tu rol no tiene permiso para …»; `escritura`
 * avisa que, sin respuesta clara, no se sabe si la operación quedó hecha (con texto propio si es otra
 * operación que abrir la jornada).
 */
export function mensajeErrorCaja(error: unknown, que: string, escritura: boolean | string = false) {
  const e = toApiError(error)
  const porCodigo = MENSAJES_CODIGO[e.code]
  if (porCodigo) return porCodigo
  if (e.status === 403) return `Tu rol no tiene permiso para ${que}.`
  if (e.status === 429) return 'Hiciste demasiados intentos seguidos. Espera un momento y vuelve a intentarlo.'
  if (operacionSinConfirmar(error)) {
    if (typeof escritura === 'string') return escritura
    return escritura ? SIN_CONFIRMAR_JORNADA : 'No pudimos conectar con el servidor. Inténtalo de nuevo en un momento.'
  }
  if ((e.status === 400 || e.status === 422) && e.fields.length > 0) return 'Revisa los campos marcados.'
  // 409 u otros 4xx traen un detalle legible del backend
  return e.message
}
