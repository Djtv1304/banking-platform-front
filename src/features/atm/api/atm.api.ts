import type { z } from 'zod'

import { aceptadaSchema, ApiError, apiClient, toApiError } from '@/shared/api'
import {
  ATM_ENDPOINTS,
  alertaIntegridadCuadreSchema,
  cuadreSchema,
  gavetaSchema,
  liquidacionSchema,
  paginaPartidasSchema,
  historialEstadoSchema,
  paginaMovimientosSchema,
  paginaCuadresSchema,
  paginaTerminalesSchema,
  solicitudEfectivoSchema,
  terminalSchema,
  type AbrirCuadre,
  type Arqueo,
  type GavetaConfig,
  type NuevaSolicitudEfectivo,
  type TerminalAlta,
  type TerminalEdicion,
} from '@/features/atm/api/atm.contract'

const RESPUESTA_INVALIDA = 'No pudimos leer la respuesta del servidor. Inténtalo más tarde.'

function validar<T extends z.ZodType>(schema: T, data: unknown, status: number): z.infer<T> {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError(RESPUESTA_INVALIDA, status, 'respuesta_invalida')
  return result.data
}

export function mensajeErrorAtm(error: unknown, que: string) {
  const e = toApiError(error)
  if (e.status === 403) return `Tu rol no tiene permiso para ${que}.`
  if (e.status === 404) return 'No encontramos el registro. Puede que ya no exista.'
  if (e.status === 429) return 'Hiciste demasiadas consultas seguidas. Espera un momento y vuelve a intentarlo.'
  return e.message
}

export async function listarTerminales(params: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.terminales, { params, signal })
  return validar(paginaTerminalesSchema, data, status)
}

export async function cambiarEstadoTerminal(id: number, estado: string, motivo?: string) {
  const { data, status } = await apiClient.patch<unknown>(ATM_ENDPOINTS.estado(id), { estado, ...(motivo ? { motivo } : {}) })
  return validar(terminalSchema, data, status)
}

export async function listarGavetas(id: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.gavetas(id), { signal })
  return validar(gavetaSchema.array(), data, status)
}

export async function listarSolicitudesEfectivo(params: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.solicitudes, { params, signal })
  return validar(solicitudEfectivoSchema.array(), data, status)
}

export async function confirmarSolicitudEfectivo(id: number) {
  const { data, status } = await apiClient.post<unknown>(ATM_ENDPOINTS.confirmar(id), {})
  return validar(solicitudEfectivoSchema, data, status)
}

export async function rechazarSolicitudEfectivo(id: number, motivo: string) {
  const { data, status } = await apiClient.post<unknown>(ATM_ENDPOINTS.rechazar(id), { motivo })
  return validar(solicitudEfectivoSchema, data, status)
}

export async function listarCuadres(params: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.cuadres, { params, signal })
  return validar(paginaCuadresSchema, data, status)
}

export async function abrirCuadre(idATM: number, cuerpo: AbrirCuadre) {
  const { data, status } = await apiClient.post<unknown>(ATM_ENDPOINTS.abrirCuadre(idATM), cuerpo)
  return validar(cuadreSchema, data, status)
}

export async function registrarArqueo(idCuadre: number, cuerpo: Arqueo) {
  const { data, status } = await apiClient.patch<unknown>(ATM_ENDPOINTS.arqueo(idCuadre), cuerpo)
  return validar(cuadreSchema, data, status)
}

export async function iniciarRevisionCuadre(idCuadre: number) {
  const { data, status } = await apiClient.patch<unknown>(ATM_ENDPOINTS.revision(idCuadre))
  return validar(cuadreSchema, data, status)
}

export async function cerrarCuadre(idCuadre: number, resolucion: string) {
  const { data, status } = await apiClient.patch<unknown>(ATM_ENDPOINTS.cierre(idCuadre), { resolucion })
  return validar(cuadreSchema, data, status)
}

export async function obtenerAlertaIntegridadCuadre(idCuadreATM: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.alertaIntegridad(idCuadreATM), { signal })
  return validar(alertaIntegridadCuadreSchema, data, status)
}

/** Queda pendiente de aprobación por doble control (202) */
export async function solicitarReingresoCuadre(idCuadreATM: number, motivo?: string) {
  const limpio = motivo?.trim()
  const { data, status } = await apiClient.post<unknown>(
    ATM_ENDPOINTS.reingreso(idCuadreATM),
    limpio ? { motivo: limpio } : {},
  )
  return validar(aceptadaSchema, data, status)
}

export async function crearTerminal(cuerpo: TerminalAlta) {
  const { data, status } = await apiClient.post<unknown>(ATM_ENDPOINTS.terminales, cuerpo)
  return validar(terminalSchema, data, status)
}

export async function editarTerminal(id: number, cuerpo: TerminalEdicion) {
  const { data, status } = await apiClient.patch<unknown>(ATM_ENDPOINTS.terminal(id), cuerpo)
  return validar(terminalSchema, data, status)
}

export async function configurarGaveta(id: number, numero: number, cuerpo: GavetaConfig) {
  const { data, status } = await apiClient.put<unknown>(ATM_ENDPOINTS.gaveta(id, numero), cuerpo)
  return validar(gavetaSchema.array(), data, status)
}

/** Queda Pendiente: la confirma otra persona (doble custodia) */
export async function solicitarEfectivo(id: number, tipo: 'Abastecimiento' | 'Descarga', cuerpo: NuevaSolicitudEfectivo) {
  const url = tipo === 'Descarga' ? ATM_ENDPOINTS.descargas(id) : ATM_ENDPOINTS.abastecimientos(id)
  const { data, status } = await apiClient.post<unknown>(url, cuerpo)
  return validar(solicitudEfectivoSchema, data, status)
}

/** Cuerpo text/csv; el nombre viaja en X-Nombre-Archivo (solo ASCII) */
export async function importarLiquidacion(idRed: number, idCuentaContableBanco: number, archivo: File) {
  const nombre = archivo.name.replace(/[^\x20-\x7E]/g, '_')
  const { data, status } = await apiClient.post<unknown>(ATM_ENDPOINTS.redesLiquidaciones(idRed), await archivo.text(), {
    params: { idCuentaContableBanco },
    headers: { 'Content-Type': 'text/csv', 'X-Nombre-Archivo': nombre },
  })
  return validar(liquidacionSchema, data, status)
}

export async function aplicarLiquidacion(idRed: number, id: number) {
  const { data, status } = await apiClient.post<unknown>(ATM_ENDPOINTS.redesAplicar(idRed, id), {})
  return validar(aceptadaSchema, data, status)
}

export async function listarPartidasRed(params: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.redesPartidas, { params, signal })
  return validar(paginaPartidasSchema, data, status)
}

/** Mensajes en español para los errores propios de redes; el resto sigue a mensajeErrorAtm */
export function mensajeErrorRedes(error: unknown, que: string) {
  const e = toApiError(error)
  if (e.code === 'ARCHIVO_YA_IMPORTADO') return 'Este archivo ya fue importado antes.'
  if (e.code === 'ARCHIVO_INVALIDO') return 'El archivo no es válido. Usa un CSV UTF-8 con las columnas Sentido, Referencia, Monto y Fecha.'
  if (e.code === 'RED_NO_ENCONTRADA') return 'La red de pago no existe.'
  if (e.code === 'CUENTA_BANCO_INVALIDA') return 'La cuenta contable del banco no es válida.'
  if (e.code === 'LIQUIDACION_YA_APLICADA') return 'Esta liquidación ya fue aplicada o está pendiente de aprobación.'
  return mensajeErrorAtm(error, que)
}

export async function listarHistorialEstados(id: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.historialEstados(id), { signal })
  return validar(historialEstadoSchema.array(), data, status)
}

export async function listarMovimientosTerminal(id: number, params: Record<string, string>, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ATM_ENDPOINTS.transacciones(id), { params, signal })
  return validar(paginaMovimientosSchema, data, status)
}
