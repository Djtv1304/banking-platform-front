import { isMessage, translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import type { z } from 'zod'


import { aceptadaSchema, ApiError, apiClient, mensajePropio, toApiError } from '@/shared/api'
import { certificadosVentanillaSchema } from '@/features/caja/api/certificados.contract'
import {
  comprobanteDepositoSchema,
  MAXIMO_SERIES,
  prevalidacionDepositoSchema,
  solicitudMonetariaSchema,
  type DatosDeposito,
  type Deposito,
  type SeriesDeposito,
  type SolicitudMonetaria,
  type TipoIngreso,
} from '@/features/caja/api/deposito.contract'
import {
  comprobanteRetiroSchema,
  prevalidacionRetiroSchema,
  type DatosRetiro,
  type Retiro,
} from '@/features/caja/api/retiro.contract'
import {
  abrirJornadaSchema,
  autorizadorDotacionSchema,
  autorizarCuadreSchema,
  borradorConteoSchema,
  bovedaDotacionSchema,
  CAJA_ENDPOINTS,
  cajaFisicaSchema,
  cambioEstadoCajaSchema,
  resultadoEstadoCajaSchema,
  confirmarDevolucionSchema,
  conteoSchema,
  cuadreSchema,
  devolucionSchema,
  dotacionSchema,
  finDeDiaSchema,
  generarCuadreSchema,
  jornadaSchema,
  paginaJornadasSchema,
  paginaMovimientosCajaSchema,
  rechazarDotacionSchema,
  solicitarDevolucionSchema,
  solicitarDotacionSchema,
  solicitudDevolucionSchema,
  solicitudDotacionSchema,
  type AbrirJornada,
  type Conteo,
  type PiezaDotacion,
  type SolicitarDevolucion,
  type SolicitarDotacion,
  type SolicitudDevolucion,
} from '@/features/caja/api/caja.contract'
import { formatearMonto } from '@/features/caja/lib/formato'
import { cuentaDestinoSchema, operacionPendienteSchema, type Transferencia } from '@/features/caja/api/transferencia.contract'
import { tiposPropiosCuentaSchema } from '@/features/caja/api/tipos-propios.contract'
import { reversoEndpoint, solicitudReversoSchema, type SolicitudReverso } from '@/features/caja/api/reverso.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'
const SIN_CONFIRMAR = 'sin_confirmar'

function validar<T extends z.ZodType>(schema: T, data: unknown, status: number, codigo = 'respuesta_invalida'): z.infer<T> {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, codigo)
  return result.data
}

/** E7-03 y E7-10 · Prevalida un depósito o un aporte sin registroUnico ni piezas: informa qué billetes exigen serie */
export async function prevalidarDeposito(idJornada: number, deposito: DatosDeposito, tipo: TipoIngreso = 'Deposito') {
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.prevalidacion(idJornada), { ...deposito, tipo })
  const previsto = validar(prevalidacionDepositoSchema, data, status)
  if (previsto.tipo !== tipo || previsto.monto !== deposito.monto) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return previsto
}

/** Registra una operación de efectivo: 201 (o 200 si se repite) trae el comprobante y 202 la solicitud de aprobación */
async function registrarOperacion<T extends z.ZodType>(url: string, cuerpo: Deposito | Retiro, schema: T, sinConfirmar: string) {
  const { data, status } = await apiClient.post<unknown>(url, cuerpo)
  if (status === 202) return { tipo: 'solicitud' as const, solicitud: validar(aceptadaSchema, data, status, SIN_CONFIRMAR) }
  if (status === 200 || status === 201) {
    return { tipo: 'comprobante' as const, comprobante: validar(schema, data, status, SIN_CONFIRMAR) }
  }
  throw new ApiError(sinConfirmar, status, SIN_CONFIRMAR)
}

export const registrarDeposito = (idJornada: number, deposito: Deposito) =>
  registrarOperacion(CAJA_ENDPOINTS.depositos(idJornada), deposito, comprobanteDepositoSchema, 'No pudimos confirmar el depósito.')

/** E7-10 · Aporte a certificados: el mismo cuerpo que el depósito, en su propia ruta */
export const registrarAporte = (idJornada: number, aporte: Deposito) =>
  registrarOperacion(CAJA_ENDPOINTS.aportes(idJornada), aporte, comprobanteDepositoSchema, 'No pudimos confirmar el aporte.')

/** E7-10 · Tope del aporte y redención por pagar de una cuenta de certificados */
export async function obtenerCertificadosVentanilla(idCuenta: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.certificados(idCuenta), { signal })
  return validar(certificadosVentanillaSchema, data, status)
}

export async function listarTiposPropiosCuenta(idCuenta: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.tiposPropios(idCuenta), { signal })
  return validar(tiposPropiosCuentaSchema, data, status)
}

/** E7-04 · El backend calcula comisión, total y disponible; con fondos o efectivo insuficientes responde 422/409 */
export async function prevalidarRetiro(idJornada: number, retiro: DatosRetiro) {
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.prevalidacion(idJornada), {
    ...retiro,
    tipo: 'Retiro',
  })
  return validar(prevalidacionRetiroSchema, data, status)
}

export const registrarRetiro = (idJornada: number, retiro: Retiro) =>
  registrarOperacion(CAJA_ENDPOINTS.retiros(idJornada), retiro, comprobanteRetiroSchema, 'No pudimos confirmar el retiro.')

export async function consultarSolicitudMonetaria(idSolicitud: number) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.solicitudMonetaria(idSolicitud))
  return validar(solicitudMonetariaSchema, data, status)
}

export async function registrarSeriesDeposito(idTransaccion: number, series: SeriesDeposito) {
  const { status } = await apiClient.post(CAJA_ENDPOINTS.seriesDeposito(idTransaccion), series)
  if (status !== 204) throw new ApiError('No pudimos confirmar el registro de las series.', status, SIN_CONFIRMAR)
}

/** CAJ-01 · Alta sin límite inicial ni reintento automático. */
export async function crearCajaFisica(cuerpo: {
  idAgencia: string
  codigoCaja: string
  estado: boolean
  descripcionEstado?: string
}) {
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.cajasFisicas, cuerpo)
  const caja = validar(cajaFisicaSchema, data, status, SIN_CONFIRMAR)
  if (status !== 201 || caja.idAgencia !== cuerpo.idAgencia || caja.codigoCaja !== cuerpo.codigoCaja.toUpperCase() || caja.estado !== cuerpo.estado) {
    throw new ApiError('Consulta las cajas antes de repetir el alta.', status, SIN_CONFIRMAR)
  }
  return caja
}

/** Ventanillas activas dentro del alcance de la sesión. */
export async function listarCajasFisicas(signal?: AbortSignal) {
  return consultarCajasFisicas({ activa: true }, signal)
}

export async function consultarCajasFisicas(params: { activa?: boolean; idAgencia?: string }, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.cajasFisicas, { params, signal })
  return validar(cajaFisicaSchema.array(), data, status)
}

/** Activa o desactiva una ventanilla (solo ADMIN). Motivo obligatorio al desactivar. */
export async function cambiarEstadoCaja(id: number, cambio: { activa: boolean; motivo?: string }) {
  const cuerpo = cambioEstadoCajaSchema.parse(cambio)
  const { data, status } = await apiClient.patch<unknown>(CAJA_ENDPOINTS.estadoCaja(id), cuerpo)
  return validar(resultadoEstadoCajaSchema, data, status)
}

export async function solicitarLimiteEfectivo(id: number, limiteEfectivoCaja: number) {
  const { data, status } = await apiClient.put<unknown>(CAJA_ENDPOINTS.limiteEfectivo(id), { limiteEfectivoCaja })
  if (status !== 202) throw new ApiError('No pudimos confirmar la solicitud. Consulta Aprobaciones antes de repetir.', status, SIN_CONFIRMAR)
  return validar(aceptadaSchema, data, status, SIN_CONFIRMAR)
}

/**
 * E7-08 · TRX-03 deja el reverso pendiente de aprobación. Nunca se reintenta solo: la ruta no admite clave de
 * idempotencia y una respuesta perdida no prueba que la solicitud no se haya registrado.
 */
export async function solicitarReverso(idTransaccion: number, solicitud: SolicitudReverso) {
  const body = solicitudReversoSchema.parse(solicitud)
  const { data, status } = await apiClient.post<unknown>(reversoEndpoint(idTransaccion), body)
  if (status !== 202) throw new ApiError('No pudimos confirmar la solicitud. Consulta Aprobaciones antes de repetir.', status, SIN_CONFIRMAR)
  return validar(aceptadaSchema, data, status, SIN_CONFIRMAR)
}

export interface FiltrosJornadas {
  idAgencia?: string
  estado?: string
  desde?: string
  hasta?: string
  page: number
  pageSize: number
}

export async function consultarJornadas(params: FiltrosJornadas, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.jornadas, { params, signal })
  return validar(paginaJornadasSchema, data, status)
}

export async function consultarCuentaDestino(numeroCuentaDestino: string) {
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.cuentaDestino, { numeroCuentaDestino })
  return validar(cuentaDestinoSchema, data, status)
}

export async function registrarTransferencia(idJornada: number, transferencia: Transferencia) {
  const { data, status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.transferencias(idJornada), transferencia)
  if (status === 202) {
    const espera = operacionPendienteSchema.safeParse(data)
    if (espera.success) return { tipo: 'espera' as const, operacion: espera.data }
    return { tipo: 'solicitud' as const, solicitud: validar(aceptadaSchema, data, status, SIN_CONFIRMAR) }
  }
  if (status === 200 || status === 201) {
    return { tipo: 'comprobante' as const, comprobante: validar(comprobanteRetiroSchema, data, status, SIN_CONFIRMAR) }
  }
  throw new ApiError('No pudimos confirmar la transferencia.', status, SIN_CONFIRMAR)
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

/** E7-07 · PDF del comprobante: el back decide si es el original o una reimpresión y la registra */
export async function obtenerComprobante(idTransaccion: number) {
  const { data, status } = await apiClient.get<Blob>(CAJA_ENDPOINTS.comprobante(idTransaccion), { responseType: 'blob' })
  if (!(data instanceof Blob) || data.type.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
    throw new ApiError('La respuesta no contiene el comprobante.', status, 'respuesta_invalida')
  }
  return data
}

/** CAJ-12 · Movimientos de la jornada por páginas, del más reciente al más antiguo */
export async function listarUltimosMovimientos(idJornada: number, pageSize: number, signal?: AbortSignal, page = 1) {
  const params = { page: String(page), pageSize: String(pageSize), sort: 'fechaHora,desc' }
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

/** E7-12 · Fin de día de la agencia; sin `fecha`, el backend usa el día contable en curso */
export async function obtenerFinDeDia(idAgencia: string, fecha?: string, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.finDeDia(idAgencia), { params: fecha ? { fecha } : undefined, signal })
  return validar(finDeDiaSchema, data, status)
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

/**
 * CAJ-02 · Jornadas abiertas de la agencia operativa. Se pide siempre la agencia: sin ella, un ADMIN recibe las
 * de todas, pero sus solicitudes, cuadres y devoluciones solo se pueden consultar y resolver en la agencia operativa.
 */
export async function listarJornadasAbiertas(idAgencia: string, signal?: AbortSignal) {
  const params = { estado: 'ABIERTA', idAgencia, pageSize: String(JORNADAS_ABIERTAS_MAXIMAS) }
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

/* ── Cuadre y cierre (E7-09) ─────────────────────────────────────────── */

/** Una escritura cuenta como hecha solo con un 2xx que se pudo leer; si no, el resultado es incierto */
function confirmada<T extends z.ZodType>(schema: T, { data, status }: { data: unknown; status: number }, mensaje: string): z.infer<T> {
  const result = schema.safeParse(data)
  if (status >= 300 || !result.success) throw new ApiError(mensaje, status, SIN_CONFIRMAR)
  return result.data
}

/** CAJ-14 · Cuadre de la jornada; `null` si todavía no se genera (404 CUADRE_NO_ENCONTRADO) */
export async function obtenerCuadre(idJornada: number, signal?: AbortSignal) {
  try {
    const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.cuadre(idJornada), { signal })
    return validar(cuadreSchema, data, status)
  } catch (error) {
    const e = toApiError(error)
    if (e.status === 404 && e.code === 'CUADRE_NO_ENCONTRADO') return null
    throw error
  }
}

/** CAJ-13 · Abre la hoja de cuadre con los totales de la jornada */
export async function generarCuadre(idJornada: number) {
  const body = generarCuadreSchema.parse({})
  return confirmada(cuadreSchema, await apiClient.post<unknown>(CAJA_ENDPOINTS.cuadre(idJornada), body), 'No pudimos confirmar el inicio del cuadre.')
}

/** CAJ-16 · Guarda en el back el conteo por denominación, que la devolución y el cierre comparan después */
export async function guardarBorradorConteo(idJornada: number, desglose: readonly PiezaDotacion[]) {
  const body = borradorConteoSchema.parse({ desglose })
  await apiClient.put<unknown>(CAJA_ENDPOINTS.borradorConteo(idJornada), body)
}

/**
 * CAJ-16 · Guarda el efectivo contado; el back recalcula los totales y la diferencia. Si la jornada lleva
 * inventario por denominación (E7-08) y pide el desglose, se guarda el borrador y se registra de nuevo.
 * El borrador no se envía siempre porque el back no deja cambiarlo después del primer conteo, y un
 * recuento con otro total quedaría bloqueado.
 */
export async function registrarConteo(idJornada: number, conteo: Conteo, desglose: readonly PiezaDotacion[] = []) {
  const body = conteoSchema.parse(conteo)
  const enviar = async () =>
    confirmada(cuadreSchema, await apiClient.put<unknown>(CAJA_ENDPOINTS.conteo(idJornada), body), 'No pudimos confirmar el conteo.')
  try {
    return await enviar()
  } catch (error) {
    if (desglose.length === 0 || toApiError(error).code !== 'DESGLOSE_REQUERIDO') throw error
    await guardarBorradorConteo(idJornada, desglose)
    return enviar()
  }
}

/** Devoluciones que esperan al supervisor. El back deja de listarlas cuando se confirman o se cancelan */
export async function listarSolicitudesDevolucion(idJornada: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(CAJA_ENDPOINTS.solicitudesDevolucion(idJornada), { signal })
  return validar(solicitudDevolucionSchema.array(), data, status)
}

/** El cajero pide devolver lo contado; el efectivo no se mueve hasta que el supervisor confirma que lo recibió */
export async function solicitarDevolucion(idJornada: number, solicitud: SolicitarDevolucion, clave: string) {
  const body = solicitarDevolucionSchema.parse(solicitud)
  const respuesta = await apiClient.post<unknown>(CAJA_ENDPOINTS.solicitudesDevolucion(idJornada), body, { headers: { 'Idempotency-Key': clave } })
  return confirmada(solicitudDevolucionSchema, respuesta, 'No pudimos confirmar el envío de la solicitud.')
}

export async function cancelarDevolucion(idJornada: number, clave: string) {
  const { status } = await apiClient.post<unknown>(CAJA_ENDPOINTS.cancelarDevolucion(idJornada), undefined, { headers: { 'Idempotency-Key': clave } })
  if (status !== 204) throw new ApiError('No pudimos confirmar la cancelación.', status, SIN_CONFIRMAR)
}

/**
 * CAJ-15 · El supervisor elegido confirma que recibió el efectivo: recién aquí entra a la bóveda. Va con la
 * clave de la solicitud, así que repetirla no lo mueve dos veces.
 */
export async function confirmarDevolucion(idJornada: number, { clave, autorizadoPor, datos }: SolicitudDevolucion) {
  const body = confirmarDevolucionSchema.parse({
    idBovedaDestino: datos.idBovedaDestino,
    autorizadoPor,
    desglose: datos.desglose,
    ...(datos.idCuadreCaja != null ? { idCuadreCaja: datos.idCuadreCaja } : {}),
    ...(datos.observacion ? { observacion: datos.observacion } : {}),
  })
  const respuesta = await apiClient.post<unknown>(CAJA_ENDPOINTS.devoluciones(idJornada), body, { headers: { 'Idempotency-Key': clave } })
  return confirmada(devolucionSchema, respuesta, 'No pudimos confirmar la devolución.')
}

/** CAJ-17 · El supervisor acepta la diferencia del conteo; desde ahí el cajero ya no puede volver a contar */
export async function autorizarCuadre(idJornada: number, observaciones: string) {
  const body = autorizarCuadreSchema.parse({ observaciones })
  return confirmada(cuadreSchema, await apiClient.post<unknown>(CAJA_ENDPOINTS.autorizarCuadre(idJornada), body), 'No pudimos confirmar la autorización.')
}

/** CAJ-18 · Cierra la jornada; el back exige conteo vigente, la diferencia autorizada y lo contado en la bóveda */
export async function cerrarJornada(idJornada: number) {
  return confirmada(jornadaSchema, await apiClient.post<unknown>(CAJA_ENDPOINTS.cierre(idJornada)), 'No pudimos confirmar el cierre de la jornada.')
}

/**
 * 5xx que el backend devuelve antes de registrar nada o dentro de la transacción que revierte: son una
 * respuesta definitiva, no una incierta. CONFIGURACION_INCOMPLETA sale de validadores previos o del núcleo
 * de operaciones (una sola transacción), así que no deja aplicación parcial.
 */
const DEFINITIVOS_5XX = new Set(['CONFIGURACION_INCOMPLETA'])

/** Sin respuesta clara (red, 5xx o una respuesta que no se pudo leer): no se sabe si la jornada quedó abierta */
export function operacionSinConfirmar(error: unknown) {
  const e = toApiError(error)
  if (e.status !== null && DEFINITIVOS_5XX.has(e.code)) return false
  return e.status === null || e.status >= 500 || e.code === SIN_CONFIRMAR
}

/** Códigos de negocio de la jornada (CAJ-03 a CAJ-12) con un texto que dice qué hacer */
const MENSAJES_CODIGO: Record<string, string> = {
  CAJA_CON_JORNADA: 'La ventanilla tiene una jornada abierta. Pide que la cierren antes de desactivarla.',
  CAJA_CON_EFECTIVO: 'La ventanilla tiene una dotación de efectivo pendiente. Resuélvela antes de desactivarla.',
  AGENCIA_INACTIVA: 'La agencia está inactiva. Actívala antes de reactivar sus ventanillas.',
  MOTIVO_REQUERIDO: 'Indica el motivo para desactivar la ventanilla.',
  CAJA_EN_USO: 'Esa ventanilla ya tiene una jornada abierta. Elige otra ventanilla libre.',
  LIMITE_CAJA_PENDIENTE: 'Esta caja necesita un límite de efectivo aprobado para abrir la jornada. Solicita su configuración en Matriz.',
  LIMITE_CAJA_INSUFICIENTE: 'El límite aprobado es inferior al mínimo de apertura. Solicita su revisión en Matriz.',
  LIMITE_CAJA_EXCEDIDO: 'El dinero inicial supera el límite de efectivo de la caja. Revisa el monto de apertura.',
  CAJA_INACTIVA: 'Esa ventanilla está inactiva. Elige otra o pide a tu supervisor que la active.',
  CAJA_FISICA_NO_ENCONTRADA: 'La ventanilla elegida ya no existe. Actualiza la lista y elige otra.',
  CAJERO_YA_TIENE_JORNADA_ABIERTA: 'Ya tienes una jornada abierta. Actualiza la pantalla para verla.',
  CAJERO_NO_ASIGNADO_A_AGENCIA: 'Esa ventanilla no es de tu agencia principal vigente, o no tienes una asignada. Pide a quien administra los accesos que revise tu agencia.',
  AGENCIA_NO_ACTIVA: 'No puedes abrir la ventanilla porque su agencia está inactiva. Avisa a tu supervisor.',
  SIN_JORNADA_ABIERTA: 'No tienes una jornada abierta.',
  JORNADA_NO_ENCONTRADA: 'No encontramos la jornada. Puede que ya no exista o que no sea tuya.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario todavía no está habilitado para operar en caja. Pide a quien administra los accesos que lo vincule.',
  USUARIO_NO_REGISTRADO: 'Tu usuario todavía no está registrado en la cooperativa. Pide a quien administra los accesos que lo habilite.',
  AGENCIA_NO_ASIGNADA: 'No tienes una agencia asignada. Pide a tu supervisor que te asigne a una.',
  SIN_ACCESO_AGENCIA: 'No tienes acceso a la agencia de esa ventanilla. Pide a tu supervisor que revise tu asignación.',
  CONTEXTO_AGENCIA_DESACTUALIZADO: 'Cambió tu agencia de trabajo. Recarga la página y vuelve a intentarlo.',
  // Dotación en dos pasos (E7-02)
  JORNADA_NO_ABIERTA: 'Tu jornada ya no está abierta. Actualiza la pantalla.',
  AUTORIZADOR_NO_VALIDO: 'Ese supervisor ya no está habilitado. Actualiza la lista y elige otro.',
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
  DOTACION_INICIAL_INSUFICIENTE: 'La dotación inicial no alcanza el monto mínimo de apertura de tu agencia.',
  DOTACION_INICIAL_YA_CONFIRMADA: 'Tu jornada ya recibió su dotación inicial. Actualiza la pantalla; si necesitas más efectivo, pide una dotación adicional.',
  DOTACION_INICIAL_CUADRE_EXISTENTE: 'El cuadre de tu jornada ya registró otro saldo inicial. Avisa a tu supervisor.',
  // Configuración, horario y calendario de la agencia
  CONFIGURACION_INCOMPLETA: 'Falta completar una configuración de caja y la operación no se registró. Avisa a tu supervisor para que la revisen.',
  FUERA_DE_HORARIO: 'La agencia está fuera de su horario de atención. Vuelve a intentarlo dentro del horario.',
  HORARIO_NO_CONFIGURADO: 'La agencia no tiene un horario de atención válido para hoy. Avisa a tu supervisor.',
  CALENDARIO_SIN_FECHA: 'El calendario institucional no tiene cargada la fecha de hoy. Avisa a contabilidad.',
  DIA_CERRADO: 'El día contable ya está cerrado y no admite operaciones.',
  PERIODO_CERRADO: 'El período contable está cerrado y no admite operaciones. Avisa a contabilidad.',
  // Comprobante (E7-07)
  TRANSACCION_NO_ENCONTRADA: 'No encontramos esa operación en tu jornada.',
  COMPROBANTE_NO_DISPONIBLE: 'Esta operación no tiene comprobante.',
  // Cuadre y cierre (E7-09)
  SOLICITUDES_PENDIENTES: 'Tienes operaciones esperando aprobación. Cuando se resuelvan, vuelve a intentarlo.',
  CUADRE_YA_EXISTE: 'Tu jornada ya tiene un cuadre. Actualiza la pantalla.',
  CUADRE_NO_ENCONTRADO: 'Tu jornada todavía no tiene cuadre. Actualiza la pantalla.',
  CUADRE_NO_GENERADO: 'Tu jornada todavía no tiene cuadre. Actualiza la pantalla.',
  CUADRE_PENDIENTE_DE_CONTEO: 'Primero registra el conteo del efectivo.',
  CUADRE_DESACTUALIZADO: 'Hubo operaciones después de tu conteo. Vuelve a contar el efectivo.',
  CUADRE_YA_CERRADO: 'El cuadre ya fue autorizado y no admite cambios. Actualiza la pantalla.',
  CUADRE_NO_AUTORIZADO: 'Tu cuadre tiene diferencia: un supervisor de tu agencia debe autorizarla antes del cierre.',
  CUADRE_NO_CORRESPONDE: 'El cuadre no corresponde a tu jornada. Actualiza la pantalla.',
  DOBLE_CUSTODIA_VIOLADA: 'El efectivo lo recibe otra persona: elige a un supervisor que no seas tú.',
  CUSTODIO_NO_HABILITADO: 'Ese supervisor no puede recibir el efectivo. Actualiza la lista y elige otro.',
  CLAVE_IDEMPOTENCIA_REUTILIZADA: 'Esta solicitud cambió mientras se enviaba. Actualiza la pantalla y vuelve a intentarlo.',
  SOLICITUD_DEVOLUCION_NO_ENCONTRADA: 'No encontramos la solicitud. Actualiza la pantalla.',
  DEVOLUCION_YA_CONFIRMADA: 'El supervisor ya confirmó que recibió el efectivo.',
  DEVOLUCIONES_PENDIENTES: 'Un supervisor todavía debe confirmar que recibió tu efectivo.',
  EFECTIVO_NO_DEVUELTO: 'Todavía no consta que la bóveda recibió el efectivo que contaste.',
  CUADRE_YA_DEVUELTO: 'El efectivo que contaste ya está en la bóveda y el conteo no admite cambios.',
  // Inventario por denominación de la jornada (E7-08)
  DESGLOSE_REQUERIDO: 'Falta el detalle de billetes y monedas. Revisa las cantidades y vuelve a intentarlo.',
  PIEZAS_INSUFICIENTES: 'Tu ventanilla no tiene esos billetes y monedas. Revisa las cantidades.',
  DEVOLUCION_NO_COINCIDE_CON_CONTEO: 'Devuelve exactamente los billetes y monedas de tu conteo.',
  CONTEO_NO_COINCIDE_CON_BORRADOR: 'El total no coincide con los billetes y monedas de tu primer conteo. Avisa a tu supervisor.',
  BORRADOR_CONTEO_NO_EDITABLE: 'Tu conteo ya se registró y no admite cambios. Actualiza la pantalla.',
  INVENTARIO_NO_CONCILIADO: 'Los billetes y monedas de tu jornada no coinciden con sus movimientos. Avisa a tu supervisor.',
  DOTACION_SIN_DESGLOSE: 'La dotación no tiene el detalle de billetes y monedas. Avisa a tu supervisor.',
  JORNADA_CANCELADA: 'Tu jornada fue cancelada. Actualiza la pantalla.',
  JORNADA_YA_CERRADA: 'Tu jornada ya está cerrada. Actualiza la pantalla.',
  LIMITE_EFECTIVO_CAJA_EXCEDIDO: 'Con esta dotación la ventanilla pasaría su límite de efectivo. Recházala o pide al cajero un monto menor.',
  // Tipos de transacción propios (PAR-I04)
  TIPO_PROPIO_NO_DISPONIBLE: 'Ese tipo de transacción ya no está disponible. Elige otro.',
  TIPO_PROPIO_NO_PERMITIDO_EN_CANAL: 'Ese tipo de transacción ya no se usa en ventanilla. Elige otro.',
  TIPO_PROPIO_NO_ADMITE_PRODUCTO: 'Esta cuenta no admite ese tipo de transacción. Elige otro.',
}

function traducirMensajePropio(mensaje: string, language: Language) {
  return isMessage(mensaje) ? translate(language, mensaje) : mensaje
}

const SIN_CONFIRMAR_JORNADA = 'No pudimos confirmar si la jornada quedó abierta. Actualiza la pantalla y revisa antes de volver a intentarlo.'

/**
 * Mensaje de un error de la ventanilla. `que` completa «Tu rol no tiene permiso para …»; `escritura`
 * avisa que, sin respuesta clara, no se sabe si la operación quedó hecha (con texto propio si es otra
 * operación que abrir la jornada).
 */
export function mensajeErrorCaja(error: unknown, que: string, escritura: boolean | string = false, language: Language = 'es') {
  const e = toApiError(error)
  const porCodigo = MENSAJES_CODIGO[e.code]
  if (porCodigo) return conMinimoApertura(traducirMensajePropio(porCodigo, language), error, language)
  if (e.status === 403) return language === 'en' ? 'Your role does not permit this action.' : `Tu rol no tiene permiso para ${que}.`
  if (e.status === 429) return traducirMensajePropio('Hiciste demasiados intentos seguidos. Espera un momento y vuelve a intentarlo.', language)
  if (operacionSinConfirmar(error)) {
    if (typeof escritura === 'string') return traducirMensajePropio(escritura, language)
    return traducirMensajePropio(escritura ? SIN_CONFIRMAR_JORNADA : 'No pudimos conectar con el servidor. Inténtalo de nuevo en un momento.', language)
  }
  if ((e.status === 400 || e.status === 422) && e.fields.length > 0) return traducirMensajePropio('Revisa los campos marcados.', language)
  if (/dotaci[oó]n\s+inicial/i.test(e.message)) return traducirMensajePropio('Solicita primero la dotación inicial en Mi ventanilla: la jornada no opera hasta recibir ese efectivo.', language)
  // 409 u otros 4xx traen un detalle legible del backend
  const propio = mensajePropio(e)
  return propio ? traducirMensajePropio(propio, language) : e.message
}

export function mensajePermisoAdministrarCaja(error: unknown, language: Language = 'es') {
  const { code } = toApiError(error)
  if (code === 'ACCESO_EXCLUSIVO_MATRIZ') return traducirMensajePropio("Selecciona Matriz como agencia operativa para administrar las cajas físicas.", language)
  if (code === 'FUNCION_NO_AUTORIZADA') return traducirMensajePropio("Tu perfil necesita el permiso de edición de agencias para administrar las cajas físicas.", language)
}

/** Los mismos códigos cuando los lee el supervisor que resuelve el cierre de un cajero */
const MENSAJES_SUPERVISOR: Record<string, string> = {
  JORNADA_NO_ABIERTA: 'La jornada ya no está abierta. Actualiza la lista.',
  JORNADA_NO_ENCONTRADA: 'No encontramos la jornada en tu agencia. Actualiza la lista.',
  CUADRE_NO_ENCONTRADO: 'La ventanilla todavía no tiene cuadre. Actualiza la lista.',
  CUADRE_NO_GENERADO: 'La ventanilla todavía no tiene cuadre. Actualiza la lista.',
  CUADRE_NO_CORRESPONDE: 'El cuadre no corresponde a esa jornada. Actualiza la lista.',
  CUADRE_PENDIENTE_DE_CONTEO: 'El cajero todavía no registra el conteo.',
  CUADRE_DESACTUALIZADO: 'Hubo operaciones después del conteo. Pide al cajero que vuelva a contar.',
  CUADRE_YA_AUTORIZADO: 'La diferencia ya fue autorizada. Actualiza la lista.',
  CUADRE_NO_AUTORIZADO: 'Primero hay que autorizar la diferencia del conteo.',
  DOBLE_CUSTODIA_VIOLADA: 'No puedes resolver el cierre de tu propia jornada: lo hace otro supervisor.',
  CUSTODIO_NO_HABILITADO: 'Esta devolución la confirma el supervisor que eligió el cajero.',
  SOLICITUD_DEVOLUCION_REQUERIDA: 'La solicitud ya no existe. Pide al cajero que la vuelva a enviar.',
  SOLICITUD_DEVOLUCION_NO_COINCIDE: 'La solicitud cambió. Pide al cajero que la cancele y la vuelva a enviar.',
  SOLICITUD_DEVOLUCION_CANCELADA: 'El cajero canceló la solicitud. Actualiza la lista.',
}

export const mensajeErrorCierre = (error: unknown, que: string, escritura: boolean | string = false, language: Language = 'es') => {
  const propio = MENSAJES_SUPERVISOR[toApiError(error).code]
  return propio ? traducirMensajePropio(propio, language) : mensajeErrorCaja(error, que, escritura, language)
}

/** Los códigos de la dotación cuando los lee el supervisor que confirma o rechaza la entrega */
const MENSAJES_DOTACION_SUPERVISOR: Record<string, string> = {
  JORNADA_NO_ABIERTA: 'La jornada del cajero ya no está abierta. Actualiza la lista.',
  AUTORIZADOR_NO_VALIDO: 'Ya no estás habilitado para resolver dotaciones de esa agencia y la solicitud sigue pendiente. Consulta al administrador.',
  DOTACION_INICIAL_INSUFICIENTE: 'La dotación inicial ya no alcanza el monto mínimo de apertura vigente. Recházala y pide al cajero una nueva.',
  DOTACION_INICIAL_YA_CONFIRMADA: 'Esa jornada ya recibió su dotación inicial. Rechaza esta solicitud; si hace falta más efectivo, el cajero puede pedir una adicional.',
  DOTACION_INICIAL_CUADRE_EXISTENTE: 'El cuadre de esa jornada ya registró otro saldo inicial. Rechaza la solicitud y avisa al cajero.',
}

export const mensajeErrorDotacionSupervisor = (error: unknown, que: string, escritura: boolean | string = false, language: Language = 'es') => {
  const propio = MENSAJES_DOTACION_SUPERVISOR[toApiError(error).code]
  return propio ? conMinimoApertura(traducirMensajePropio(propio, language), error, language) : mensajeErrorCaja(error, que, escritura, language)
}

/**
 * Respuestas con las que el backend dice que esta sesión no resuelve la solicitud: no es el supervisor que
 * eligió el cajero o es quien la pidió. Ninguna cambia con otro intento, porque la asignación es fija.
 */
export const solicitudDeOtroSupervisor = (error: unknown) => {
  const { status, code } = toApiError(error)
  return status === 403 && (code === 'AUTORIZADOR_NO_ASIGNADO' || code === 'DOBLE_CUSTODIA')
}

/** Lo que se descuenta de la cuenta y no alcanza (FONDOS_INSUFICIENTES trae `montoRequerido` como texto decimal) */
export function montoRequerido(error: unknown): number | null {
  const valor = Number(toApiError(error).montoRequerido)
  return Number.isFinite(valor) && valor > 0 ? valor : null
}

/** DOTACION_INICIAL_INSUFICIENTE trae en `montoRequerido` el mínimo de apertura vigente */
function conMinimoApertura(mensaje: string, error: unknown, language: Language = 'es') {
  if (toApiError(error).code !== 'DOTACION_INICIAL_INSUFICIENTE') return mensaje
  const minimo = montoRequerido(error)
  return minimo === null ? mensaje : `${mensaje} ${translate(language, 'El mínimo es {monto}.', { monto: formatearMonto(minimo, language) })}`
}

const SERIES_RECHAZADAS = 'Las series de billetes fueron rechazadas y la operación no se registró.'

/** CAJ-10 · Series de billetes de un ingreso de efectivo (depósito, aporte, cobro de crédito o registro posterior) */
const MENSAJES_SERIES: Record<string, string> = {
  SERIES_EFECTIVO_NO_COINCIDEN: 'Registra una serie distinta por cada billete que la requiere; la operación no se registró.',
  LIMITE_SERIES_SUPERADO: `Caja admite hasta ${MAXIMO_SERIES} series por denominación. Reparte el efectivo en otra operación.`,
  SERIES_NO_ADMITIDAS_EN_OPERACION: 'Los aportes con billetes que requieren serie aún no están habilitados.',
  SERIE_INVALIDA: SERIES_RECHAZADAS,
  SERIES_REPETIDAS: SERIES_RECHAZADAS,
  SERIES_NO_COINCIDEN_CON_CANTIDAD: SERIES_RECHAZADAS,
  SERIES_SUPERAN_MONTO: SERIES_RECHAZADAS,
  SERIE_YA_REGISTRADA: 'Alguna de esas series ya está registrada en esta operación.',
  SERIES_SUPERAN_DESGLOSE: 'Esta operación ya tiene registradas todas sus series.',
  DENOMINACION_SIN_SERIE: 'Esa denominación no requiere registrar series.',
}

/** Rechazos que se corrigen revisando otra vez la operación (con otra prevalidación) */
const REVISAR_DE_NUEVO = new Set([
  'SERIES_EFECTIVO_NO_COINCIDEN', 'SERIE_INVALIDA', 'SERIES_REPETIDAS', 'SERIES_NO_COINCIDEN_CON_CANTIDAD', 'SERIES_SUPERAN_MONTO',
])

/** 400 DATOS_INVALIDOS sobre `piezas.N` o `piezas.N.series.M`: denominaciones de las piezas enviadas que se rechazaron */
export function seriesRechazadas(error: unknown, piezas: readonly SeriesDeposito[] | undefined): ReadonlySet<number> {
  const e = toApiError(error)
  if (e.status !== 400) return new Set()
  return new Set(e.fields.flatMap(({ field }) => {
    const indice = /^piezas\.(\d+)(?:\.|$)/.exec(field)?.[1]
    const pieza = indice === undefined ? undefined : piezas?.[Number(indice)]
    return pieza ? [pieza.idDenominacion] : []
  }))
}

/**
 * Mensaje de un rechazo de series (CAJ-10), o null si el error es de otra cosa. `revisar` dice cómo volver a
 * revisar la operación en esa pantalla.
 */
export function mensajeErrorSeries(error: unknown, piezas: readonly SeriesDeposito[] | undefined, revisar: string, language: Language = 'es') {
  if (seriesRechazadas(error, piezas).size > 0) return traducirMensajePropio('Corrige las series marcadas y vuelve a confirmar.', language)
  const codigo = toApiError(error).code
  const mensaje = MENSAJES_SERIES[codigo]
  if (!mensaje) return null
  return REVISAR_DE_NUEVO.has(codigo) ? `${traducirMensajePropio(mensaje, language)} ${traducirMensajePropio(revisar, language)}` : traducirMensajePropio(mensaje, language)
}

/** E7-03 · Rechazos por quien entrega el efectivo en un depósito, aporte o cobro (persona_ventanilla.CODIGOS_RECHAZO) */
const MENSAJES_DEPOSITANTE: Record<string, string> = {
  DECLARACION_ORIGEN_FONDOS_REQUERIDA: 'El monto exige una declaración de origen de fondos. Vuelve a editar y complétala.',
  DEPOSITANTE_REQUERIDO: 'El monto exige identificar a quien entrega el efectivo. Vuelve a editar y complétalo.',
  DEPOSITANTE_NO_ES_TITULAR: 'La persona elegida no es el titular de la cuenta. Vuelve a editar y elige de nuevo.',
  PERSONA_NO_AUTORIZADA: 'Quien entrega el efectivo ya no es un autorizado vigente de la cuenta. Vuelve a editar y elige de nuevo.',
  DOCUMENTO_NO_VERIFICADO: 'Registra el documento que revisaste de quien entrega el efectivo. Vuelve a editar y complétalo.',
  DOCUMENTO_NO_COINCIDE: 'El documento no corresponde a quien entrega el efectivo. Vuelve a editar y revisa el tipo y el número.',
  TIPO_DOCUMENTO_NO_VALIDO: 'El tipo de documento ya no es válido. Vuelve a editar y elige otro.',
}

/** Mensaje de un error del depósito (E7-03): con la función apagada el backend responde 404 FUNCION_NO_DISPONIBLE */
export function mensajeErrorDeposito(error: unknown, que: string, escritura: boolean | string = false, piezas?: readonly SeriesDeposito[], language: Language = 'es') {
  const codigo = toApiError(error).code
  if (codigo === 'FUNCION_NO_DISPONIBLE') return traducirMensajePropio('Los depósitos en ventanilla no están habilitados por ahora.', language)
  return (MENSAJES_DEPOSITANTE[codigo] ? traducirMensajePropio(MENSAJES_DEPOSITANTE[codigo], language) : undefined)
    ?? mensajeErrorSeries(error, piezas, 'Vuelve a editar para revisarla de nuevo.', language)
    ?? mensajeErrorCaja(error, que, escritura, language)
}

/** Qué cambió mientras la solicitud esperaba la aprobación, según su `codigoError` */
const CAUSAS_FALLIDA: Record<string, string> = {
  OPERACION_SOLO_SOCIOS: 'Mientras se aprobaba la solicitud, el cliente dejó de cumplir el requisito de certificados de aportación.',
  AUTORIZACION_TERCEROS_REQUERIDA: 'Mientras se aprobaba la solicitud, operar con este cliente pasó a exigir la autorización para operar con terceros.',
  OPERACION_NO_AUTORIZADA: 'Mientras se aprobaba la solicitud, la operación dejó de estar autorizada para la cooperativa.',
  SERIES_EFECTIVO_NO_COINCIDEN: 'Cambiaron los billetes que requieren registrar su serie mientras se aprobaba la solicitud.',
  DECLARACION_ORIGEN_FONDOS_REQUERIDA: 'Mientras se aprobaba la solicitud, el monto pasó a exigir una declaración de origen de fondos.',
  PERSONA_NO_AUTORIZADA: 'Quien entrega el efectivo dejó de ser un autorizado vigente mientras se aprobaba la solicitud.',
  DOCUMENTO_NO_VIGENTE: 'El documento de quien entrega el efectivo dejó de estar vigente mientras se aprobaba la solicitud. Actualízalo en Clientes.',
  TIPO_PROPIO_NO_DISPONIBLE: 'Mientras se aprobaba la solicitud, el tipo de transacción elegido dejó de estar disponible para la cuenta.',
  TIPO_PROPIO_NO_PERMITIDO_EN_CANAL: 'Mientras se aprobaba la solicitud, el tipo de transacción elegido dejó de estar disponible para la cuenta.',
  TIPO_PROPIO_NO_ADMITE_PRODUCTO: 'Mientras se aprobaba la solicitud, el tipo de transacción elegido dejó de estar disponible para la cuenta.',
}

/**
 * Una solicitud monetaria Fallida (E7-06) no aplicó nada. Con estos códigos cambió algo mientras esperaba la
 * aprobación: hay que hacer otra operación, con otro registro y otra prevalidación. Con otro código, null.
 */
export function mensajeSolicitudFallida(solicitud: SolicitudMonetaria | undefined, operacion: string) {
  const causa = solicitud?.estado === 'Fallida' && solicitud.codigoError ? CAUSAS_FALLIDA[solicitud.codigoError] : undefined
  if (!causa) return null
  const accion = solicitud?.codigoError === 'DECLARACION_ORIGEN_FONDOS_REQUERIDA' ? 'haz uno nuevo e incluye la declaración' : 'haz uno nuevo'
  return `${causa} El ${operacion} no se registró: ${accion}.`
}

const MENSAJES_RETIRO: Record<string, string> = {
  PERSONA_NO_AUTORIZADA: 'Quien retira debe ser el titular o un autorizado vigente de la cuenta. Si la cuenta es de un menor de edad, retira su representante o tutor autorizado en la cuenta.',
  DOCUMENTO_NO_VERIFICADO: 'Registra el documento que revisaste de quien retira.',
  DOCUMENTO_NO_COINCIDE: 'El documento no corresponde a quien retira. Revisa el tipo y el número.',
  FONDOS_INSUFICIENTES: 'La cuenta no tiene disponible suficiente para el retiro y su comisión.',
  EFECTIVO_INSUFICIENTE_EN_CAJA: 'Tu ventanilla no tiene efectivo suficiente para este retiro. Pide una dotación.',
  PIEZAS_INSUFICIENTES: 'Tu ventanilla no tiene suficientes piezas de alguna denominación. Cambia el desglose o pide una dotación.',
  DESGLOSE_REQUERIDO: 'Ingresa los billetes y monedas que entregas.',
  DESGLOSE_NO_COINCIDE_CON_MONTO: 'El total del desglose debe coincidir con el monto del retiro.',
  DENOMINACION_NO_ENCONTRADA: 'Alguna denominación ya no está disponible. Revisa el desglose.',
  CUENTA_NO_ACTIVA: 'La cuenta no admite retiros en su estado actual.',
  FUNCION_NO_DISPONIBLE: 'Los retiros en ventanilla no están habilitados por ahora.',
}

/** Mensaje de un error del retiro; con fondos insuficientes dice cuánto se necesitaba */
export function mensajeErrorRetiro(error: unknown, que: string, escritura: boolean | string = false, language: Language = 'es') {
  const e = toApiError(error)
  const porCodigo = MENSAJES_RETIRO[e.code]
  if (!porCodigo) return mensajeErrorCaja(error, que, escritura, language)
  const requerido = e.code === 'FONDOS_INSUFICIENTES' ? montoRequerido(error) : null
  const mensaje = traducirMensajePropio(porCodigo, language)
  return requerido === null ? mensaje : `${mensaje} ${translate(language, 'Se necesitan {monto}.', { monto: formatearMonto(requerido, language) })}`
}

const MENSAJES_CERTIFICADOS: Record<string, string> = {
  CUENTA_NO_ENCONTRADA: 'No encontramos esta cuenta de certificados en tu agencia.',
  FUNCION_NO_DISPONIBLE: 'Los aportes en ventanilla no están habilitados por ahora.',
  // Aporte
  CUPO_CANAL_NO_CONFIGURADO: 'El producto de la cuenta no tiene cupo configurado para ventanilla.',
  LIMITE_INSTITUCIONAL_EXCEDIDO: 'El aporte supera el límite institucional permitido.',
  DOTACION_INICIAL_PENDIENTE: 'La jornada necesita una dotación inicial antes de recibir aportes.',
  TOPE_APORTES_EXCEDIDO: 'El aporte supera el tope de la cuenta.',
  MONTO_BAJO_APERTURA: 'El primer aporte no alcanza el mínimo de la cuenta.',
  MOTIVO_NO_CORRESPONDE: 'El motivo del aporte cambió. Vuelve a editar para ver el vigente.',
  MOTIVOS_APORTACION_NO_DISPONIBLES: 'No se puede emitir el certificado: falta el catálogo oficial de motivos. Avisa a un administrador.',
  CUENTA_SIN_APORTES: 'La cuenta no admite aportes. Revisa su estado, el del cliente y si tiene una redención.',
  CAPITAL_SOCIAL_NO_DISPONIBLE: 'No se puede calcular el tope de aportes: falta el capital social contable aplicable. Avisa a contabilidad.',
  // Pago de la redención
  MONTO_REDENCION_DISTINTO: 'El monto autorizado de la redención cambió. Vuelve a editar para ver el vigente.',
  REDENCION_NO_COINCIDE: 'La redención aprobada de la cuenta cambió. Vuelve a editar para ver la vigente.',
  REDENCION_NO_APROBADA: 'La cuenta no tiene una redención aprobada.',
  REDENCION_SIN_MONTO_AUTORIZADO: 'La redención no tiene un monto autorizado por pagar hoy.',
  REDENCION_DESACTUALIZADA: 'La redención cambió después de aprobarse. Pide que la revisen antes de pagarla.',
  COMPENSACION_NO_DISPONIBLE: 'La redención tiene deudas por compensar y todavía no se puede pagar.',
  BALANCES_NO_APROBADOS: 'No se puede pagar la redención: faltan los balances aprobados. Avisa a contabilidad.',
  CUENTA_NO_ACTIVA: 'La cuenta no admite pagos en efectivo en su estado actual.',
}

/** El back dice el monto permitido o autorizado en `bloqueos` */
function mensajeCertificados(error: unknown, language: Language) {
  const e = toApiError(error)
  const porCodigo = MENSAJES_CERTIFICADOS[e.code]
  return porCodigo && e.bloqueos.length > 0 ? `${traducirMensajePropio(porCodigo, language)} ${e.bloqueos.join('. ')}.` : porCodigo && traducirMensajePropio(porCodigo, language)
}

/** Mensaje de un error del aporte o de la consulta de certificados (E7-10) */
export const mensajeErrorAporte = (error: unknown, que: string, escritura: boolean | string = false, piezas?: readonly SeriesDeposito[], language: Language = 'es') =>
  mensajeCertificados(error, language) ?? mensajeErrorDeposito(error, que, escritura, piezas, language)

/** Mensaje de un error del pago de una redención (E7-10): lo demás es igual al retiro */
export function mensajeErrorRedencion(error: unknown, que: string, escritura: boolean | string = false, language: Language = 'es') {
  if (toApiError(error).code === 'FUNCION_NO_DISPONIBLE') return traducirMensajePropio('El pago de redenciones en ventanilla no está habilitado por ahora.', language)
  // En el aporte este código habla de quien entrega el efectivo; en el pago, de quien cobra
  if (toApiError(error).code === 'PERSONA_NO_AUTORIZADA') return traducirMensajePropio('Quien cobra debe ser el titular o un autorizado vigente de la cuenta.', language)
  const api = toApiError(error)
  const mensaje = mensajeCertificados(error, language) ?? mensajeErrorRetiro(error, que, escritura, language)
  return [mensaje, ...api.bloqueos.filter(bloqueo => !mensaje.includes(bloqueo))].join(' ')
}

const MENSAJES_FIN_DE_DIA: Record<string, string> = {
  FECHA_FUTURA: 'Esa fecha es posterior al día contable en curso. Elige ese día o uno anterior.',
  FECHA_NO_ENCONTRADA: 'Esa fecha no está en el calendario contable. Elige otro día.',
  CALENDARIO_SIN_FECHA: 'El calendario contable no tiene cargado el período en curso. Pide a contabilidad que lo revise.',
  SIN_ACCESO_AGENCIA: 'No tienes acceso a esa agencia.',
}

/** Mensaje de un error al consultar el fin de día (E7-12) */
export function mensajeErrorFinDeDia(error: unknown, language: Language = 'es') {
  const propio = MENSAJES_FIN_DE_DIA[toApiError(error).code]
  return propio ? traducirMensajePropio(propio, language) : mensajeErrorCaja(error, 'consultar el fin de día de la agencia', false, language)
}

/** E7-08 · Rechazos de la solicitud de reverso (transacciones/reversos.py) con lo que puede hacer quien la pide */
const MENSAJES_REVERSO: Record<string, string> = {
  FUNCION_NO_DISPONIBLE: 'El reverso de operaciones todavía no está habilitado.',
  INVENTARIO_DENOMINACIONES_PENDIENTE: 'El reverso de operaciones todavía no está habilitado.',
  TRANSACCION_NO_ENCONTRADA: 'No encontramos esa operación en tu agencia.',
  YA_REVERSADA: 'Esta operación ya fue reversada.',
  SOLICITUD_YA_PENDIENTE: 'Esta operación ya tiene un reverso pendiente de aprobación. Consúltalo en Aprobaciones.',
  TRANSACCION_NO_REVERSABLE: 'Esta operación no está completada y no se puede reversar.',
  JORNADA_REQUERIDA: 'Necesitas una jornada de caja abierta en la agencia de la operación, con dotación inicial y sin cuadre.',
  JORNADA_SIN_INVENTARIO: 'Tu jornada no lleva el control de billetes y monedas que exige el reverso. Avisa a tu supervisor.',
  DESGLOSE_REVERSO_INVALIDO: 'Indica los billetes y monedas del reverso: su total debe ser el monto de la operación.',
  REVERSO_TRANSFERENCIA_SIN_EFECTIVO: 'La transferencia se reversa sin billetes ni monedas.',
  SALDO_INSUFICIENTE_REVERSO: 'La cuenta ya no tiene saldo disponible para reversar esta operación.',
  CANCELACION_EFECTIVO_VIGENTE: 'Este depósito pagó un crédito. Primero hay que reversar ese pago.',
  COMISION_SIN_TRAZABILIDAD: 'La comisión de esta operación necesita una conciliación antes del reverso. Avisa a contabilidad.',
  TRANSACCION_INCONSISTENTE: 'Los registros de esta operación no coinciden y no se puede reversar. Avisa a tu supervisor.',
  SIN_PERMISO: 'No tienes permiso para solicitar reversos.',
}

const SIN_CONFIRMAR_REVERSO = 'No pudimos confirmar si la solicitud de reverso quedó registrada. Consulta Aprobaciones antes de volver a intentarlo.'

/** `REVERSO_NO_SOPORTADO` trae la causa (redención, liquidación de aportes aprobada, catálogo): se muestra tal cual */
export function mensajeErrorReverso(error: unknown, language: Language = 'es') {
  const e = toApiError(error)
  if (e.code === 'REVERSO_NO_SOPORTADO') return e.message
  const propio = MENSAJES_REVERSO[e.code]
  return propio ? traducirMensajePropio(propio, language) : mensajeErrorCaja(error, 'solicitar reversos', SIN_CONFIRMAR_REVERSO, language)
}
