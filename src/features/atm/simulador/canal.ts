import { z } from 'zod'

import { apiClient, toApiError } from '@/shared/api'

/*
 * Cliente del canal real del ATM (`/api/v1/atm/*`) para el simulador.
 * Usa fetch y no apiClient: un 401 del cajero (PIN o sesión del ATM) no debe cerrar la sesión del personal.
 * La credencial del terminal, el PAN y el PIN solo viven en memoria; nunca van a la URL, al almacenamiento del navegador ni a logs.
 */

const BASE = '/api/v1/atm'

const dinero = z.number()
const cuentaSchema = z.object({ idCuenta: z.number(), numeroCuentaEnmascarado: z.string(), tipoCuenta: z.string() })
export const sesionSchema = z.object({
  sessionToken: z.string(),
  expiresIn: z.number(),
  titular: z.string(),
  cambioPinRequerido: z.boolean().default(false),
  cuentas: z.array(cuentaSchema),
})
export const saldoSchema = z.object({
  numeroComprobante: z.string(),
  saldoContable: dinero,
  saldoRetenido: dinero,
  saldoDisponible: dinero,
  fechaHoraSistema: z.string(),
})
export const comprobanteSchema = z.object({
  numeroComprobante: z.string(),
  monto: dinero,
  comision: dinero,
  saldoDisponible: dinero,
  fechaHoraSistema: z.string(),
  denominaciones: z.array(z.object({ denominacion: z.number().optional(), cantidad: z.number().optional() }).passthrough()).default([]),
})
export const movimientoSchema = z.object({
  idMovimiento: z.number(),
  numeroComprobante: z.string(),
  tipoTransaccion: z.string(),
  tipoMovimiento: z.enum(['C', 'D']),
  monto: dinero,
  saldoPosterior: dinero,
  fechaHoraSistema: z.string(),
})
const bloqueSchema = z.object({ encryptedPinBlock: z.string(), keyReference: z.string() })

export type SesionAtm = z.infer<typeof sesionSchema>
export type CuentaAtm = SesionAtm['cuentas'][number]
export type Saldo = z.infer<typeof saldoSchema>
export type Comprobante = z.infer<typeof comprobanteSchema>
export type Movimiento = z.infer<typeof movimientoSchema>

export class ErrorCanal extends Error {
  readonly status: number
  readonly codigo: string
  constructor(mensaje: string, status: number, codigo: string) {
    super(mensaje)
    this.name = 'ErrorCanal'
    this.status = status
    this.codigo = codigo
  }
}

const MENSAJES: Record<string, string> = {
  PIN_INCORRECTO: 'PIN incorrecto. Verifica los dígitos e inténtalo de nuevo.',
  PIN_BLOQUEADO: 'La tarjeta quedó bloqueada por intentos fallidos. Debe desbloquearla el personal.',
  PIN_DEBIL: 'El PIN nuevo es muy fácil de adivinar (repetido o secuencia). Elige otro.',
  PIN_CAMBIO_REQUERIDO: 'Debes cambiar el PIN temporal antes de operar.',
  TARJETA_NO_ACTIVA: 'La tarjeta no está activa.',
  TERMINAL_NO_AUTORIZADO: 'El código del cajero o su credencial no son válidos.',
  HTTPS_REQUERIDO: 'El canal ATM exige HTTPS. Revisa el proxy de desarrollo (X-Forwarded-Proto: https).',
  FONDOS_INSUFICIENTES: 'Fondos insuficientes para esta operación.',
  ATM_SIN_EFECTIVO: 'El cajero no tiene efectivo suficiente para ese monto.',
  EFECTIVO_INSUFICIENTE: 'El cajero no tiene efectivo suficiente para ese monto.',
  CUPO_DIARIO_EXCEDIDO: 'Superaste el cupo diario de retiro.',
  LIMITE_FRECUENCIA_EXCEDIDO: 'Superaste el número de operaciones permitidas.',
  CUENTA_DESTINO_NO_ENCONTRADA: 'La cuenta destino no existe.',
  CUENTA_DESTINO_IGUAL_ORIGEN: 'La cuenta destino no puede ser la de origen.',
  REGISTRO_UNICO_REUTILIZADO: 'Esta operación ya se había enviado con otros datos. Inicia una nueva.',
  SESION_ATM_INVALIDA: 'La sesión del cajero venció. Inserta la tarjeta de nuevo.',
  FUNCION_NO_DISPONIBLE: 'Esta función aún no está disponible.',
  HSM_NO_DISPONIBLE: 'El HSM simulado no está disponible en este entorno.',
}

export const mensajeCanal = (e: unknown) =>
  e instanceof ErrorCanal ? (MENSAJES[e.codigo] ?? (e.status >= 500 ? 'El servicio no respondió. Intenta de nuevo.' : e.message)) : 'No pudimos conectarnos con el servidor.'

/** El HSM simulado o el endpoint de apoyo no existen fuera de desarrollo */
export const esEntornoNoDev = (e: unknown) => e instanceof ErrorCanal && e.status === 404 && e.codigo === 'FUNCION_NO_DISPONIBLE'

/** 12 caracteres alfanuméricos aleatorios: clave de idempotencia de una operación (registroUnico) */
export function nuevoRegistroUnico(): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('')
}

export const enmascararPan = (pan: string) => (pan.length < 8 ? '••••' : `•••• •••• •••• ${pan.slice(-4)}`)

export interface Terminal { codigoATM: string; credencial: string }

async function llamar<T extends z.ZodType>(
  t: Terminal,
  ruta: string,
  opciones: { metodo?: 'GET' | 'POST'; cuerpo?: unknown; token?: string; consulta?: Record<string, string>; schema?: T },
): Promise<z.infer<T> | null> {
  const query = opciones.consulta ? `?${new URLSearchParams(opciones.consulta).toString()}` : ''
  const headers: Record<string, string> = { Accept: 'application/json', 'X-ATM-Credential': t.credencial }
  if (opciones.cuerpo !== undefined) headers['Content-Type'] = 'application/json'
  if (opciones.token) headers.Authorization = `Bearer ${opciones.token}`
  let r: Response
  try {
    r = await fetch(`${BASE}${ruta}${query}`, {
      method: opciones.metodo ?? 'POST',
      headers,
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      credentials: 'omit',
      cache: 'no-store',
    })
  } catch {
    throw new ErrorCanal('No pudimos conectarnos con el servidor.', 0, 'RED')
  }
  if (!r.ok) {
    const cuerpo = (await r.json().catch(() => ({}))) as { codigo?: string; code?: string; detail?: unknown; title?: string }
    const detalle = typeof cuerpo.detail === 'string' ? cuerpo.detail : cuerpo.title
    throw new ErrorCanal(detalle ?? 'No se pudo completar la operación.', r.status, cuerpo.codigo ?? cuerpo.code ?? `HTTP_${r.status}`)
  }
  if (r.status === 204 || !opciones.schema) return null
  const datos = opciones.schema.safeParse(await r.json().catch(() => null))
  if (!datos.success) throw new ErrorCanal('Respuesta inesperada del servidor.', r.status, 'RESPUESTA_INVALIDA')
  return datos.data
}

/** Pide el PIN Block al HSM simulado (solo desarrollo, permiso atm-operar del personal) */
export async function armarPinBlock(pan: string, pin: string) {
  try {
    const { data } = await apiClient.post<unknown>(`${BASE}/simulador/pin-block`, { numeroTarjeta: pan, pin })
    const r = bloqueSchema.safeParse(data)
    if (!r.success) throw new ErrorCanal('Respuesta inesperada del servidor.', 200, 'RESPUESTA_INVALIDA')
    return r.data
  } catch (e) {
    if (e instanceof ErrorCanal) throw e
    const a = toApiError(e)
    throw new ErrorCanal(a.message, a.status ?? 0, a.code === 'FUNCION_NO_DISPONIBLE' || a.status === 404 ? 'FUNCION_NO_DISPONIBLE' : a.code)
  }
}

const necesita = <T>(v: T | null) => v as T

export const autenticar = async (t: Terminal, pan: string, bloque: z.infer<typeof bloqueSchema>) =>
  necesita(await llamar(t, '/auth', { cuerpo: { codigoATM: t.codigoATM, numeroTarjeta: pan, ...bloque }, schema: sesionSchema }))
export const cerrarSesion = (t: Terminal, token: string) => llamar(t, '/logout', { token }).catch(() => null)
export const consultarSaldo = async (t: Terminal, token: string, idCuenta: number, registroUnico: string) =>
  necesita(await llamar(t, '/consulta-saldo', { token, cuerpo: { idCuenta, registroUnico }, schema: saldoSchema }))
export const retirar = async (t: Terminal, token: string, idCuenta: number, monto: number, registroUnico: string) =>
  necesita(await llamar(t, '/retiros', { token, cuerpo: { idCuenta, monto, registroUnico }, schema: comprobanteSchema }))
export const transferir = async (t: Terminal, token: string, idCuentaOrigen: number, numeroCuentaDestino: string, monto: number, registroUnico: string) =>
  necesita(await llamar(t, '/transferencias', { token, cuerpo: { idCuentaOrigen, numeroCuentaDestino, monto, registroUnico }, schema: comprobanteSchema }))
export const listarMovimientos = async (t: Terminal, token: string, idCuenta: number) =>
  necesita(await llamar(t, '/movimientos', { metodo: 'GET', token, consulta: { idCuenta: String(idCuenta), limite: '10' }, schema: z.array(movimientoSchema) }))
export const cambiarPin = (t: Terminal, token: string, actual: string, nuevo: string, keyReference: string) =>
  llamar(t, '/cambio-pin', { token, cuerpo: { encryptedPinBlockActual: actual, encryptedPinBlockNuevo: nuevo, keyReference } })
