import type { ApiError } from '@/shared/api'
import { esNoDisponible } from '@/features/contabilidad/lib/mensajes'

/*
 * E4-02 · Reglas de los libros contables (mayor y balance) que el front valida antes de llamar
 * al backend, con los mismos límites que `libros.validar_rango` de Banking-Platform.
 */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

const aUtc = (iso: string) => {
  const partes = ISO.exec(iso)
  if (!partes) return null
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])]
  const ms = Date.UTC(anio, mes - 1, dia)
  const fecha = new Date(ms)
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia ? ms : null
}

const DIA_MS = 86_400_000

/** Días del rango contando los dos extremos (1 si desde = hasta), como el backend */
export function diasDelRango(desde: string, hasta: string) {
  const a = aUtc(desde)
  const b = aUtc(hasta)
  return a === null || b === null ? null : Math.round((b - a) / DIA_MS) + 1
}

export interface ErroresRango {
  fechaDesde?: string
  fechaHasta?: string
}

/** Vacío = el rango sirve */
export function validarRango(desde: string, hasta: string, maximoDias: number): ErroresRango {
  const errores: ErroresRango = {}
  if (!desde) errores.fechaDesde = 'Indica la fecha inicial.'
  else if (aUtc(desde) === null) errores.fechaDesde = 'Escribe una fecha válida: día, mes y año.'
  if (!hasta) errores.fechaHasta = 'Indica la fecha final.'
  else if (aUtc(hasta) === null) errores.fechaHasta = 'Escribe una fecha válida: día, mes y año.'
  if (errores.fechaDesde || errores.fechaHasta) return errores

  const dias = diasDelRango(desde, hasta) as number
  if (dias < 1) errores.fechaHasta = 'La fecha final no puede ser anterior a la inicial.'
  else if (dias > maximoDias) errores.fechaHasta = `El rango no puede pasar de ${maximoDias} días; este tiene ${dias}.`
  return errores
}

export interface AgenciaLibroProps {
  bloquearAgencia?: boolean
  agenciaFija?: string
  permitirTodas?: boolean
  agenciaInicial?: string
}

/** La agencia que se consulta: la fija si el alcance es parcial; si no, la elegida o la inicial */
export const agenciaDeLibro = (elegida: string, { bloquearAgencia = false, agenciaFija, permitirTodas = true, agenciaInicial }: AgenciaLibroProps) =>
  bloquearAgencia ? agenciaFija ?? '' : elegida || (!permitirTodas ? agenciaInicial ?? '' : '')

const dosDigitos = (n: number) => String(n).padStart(2, '0')

/** Del primer día del mes hasta hoy, en la fecha local */
export function rangoMesActual(hoy = new Date()) {
  const anio = hoy.getFullYear()
  const mes = dosDigitos(hoy.getMonth() + 1)
  return { fechaDesde: `${anio}-${mes}-01`, fechaHasta: `${anio}-${mes}-${dosDigitos(hoy.getDate())}` }
}

export const esDebito = (tipo: string) => tipo.trim().toUpperCase() === 'DEBITO'

export const MENSAJE_LIBROS_NO_DISPONIBLE = 'Los libros contables todavía no están disponibles en el servidor.'

/** Los comparten los libros y la consulta de asientos: el backend valida el rango igual en los tres */
export const MENSAJES_RANGO: Record<string, string> = {
  RANGO_REQUERIDO: 'Indica la fecha inicial y la final.',
  RANGO_INVALIDO: 'La fecha final no puede ser anterior a la inicial.',
  RANGO_EXCEDIDO: 'El rango de fechas es demasiado largo. Acórtalo e inténtalo de nuevo.',
}

const MENSAJES: Record<string, string> = {
  ...MENSAJES_RANGO,
  NIVEL_INVALIDO: 'El nivel debe ser 1, 2, 4 o 6 dígitos.',
  CUENTA_NO_ENCONTRADA: 'La cuenta ya no existe en el plan de cuentas.',
  AGENCIA_OPERATIVA_REQUERIDA: 'Solo puedes consultar los movimientos de tu agencia.',
  ACCESO_EXCLUSIVO_MATRIZ: 'Selecciona la agencia matriz para consultar los libros contables.',
}

export const MENSAJE_FALTA_ORG_EXPORTAR =
  'Para exportar, tu usuario necesita el permiso org-exportar en WorkOS. Pídeselo al administrador.'

const MENSAJES_EXPORTACION: Record<string, string> = {
  REP_FILAS_MAX_CSV: 'Son demasiadas filas para un CSV. Acorta el rango de fechas o agrega filtros.',
  REP_FILAS_MAX_PDF: 'Son demasiadas filas para un PDF. Acorta el rango de fechas, agrega filtros o exporta a CSV.',
  SIN_PERMISO: MENSAJE_FALTA_ORG_EXPORTAR,
}

/** #455 · Errores de la exportación del diario y del mayor; el resto, como en la consulta */
export function mensajeErrorExportacion(error: ApiError, traducir: (texto: string) => string = texto => texto) {
  return Object.hasOwn(MENSAJES_EXPORTACION, error.code) ? traducir(MENSAJES_EXPORTACION[error.code]) : mensajeErrorLibros(error, traducir)
}

export function mensajeErrorLibros(error: ApiError, traducir: (texto: string) => string = texto => texto) {
  if (esNoDisponible(error)) return traducir(MENSAJE_LIBROS_NO_DISPONIBLE)
  if (Object.hasOwn(MENSAJES, error.code)) return traducir(MENSAJES[error.code])
  if (error.status === 403) return traducir('Tu rol no tiene acceso a los libros contables.')
  return error.message
}

/** «Página 2 de 3 · 120 movimientos» */
export const resumenPaginacionMayor = (page: number, total: number, pageSize: number) =>
  `Página ${page} de ${Math.max(1, Math.ceil(total / pageSize))} · ${total} ${total === 1 ? 'movimiento' : 'movimientos'}`

/** Parámetros de CON08Mayor: sin agencia = todas las del alcance */
export function armarParametrosMayor(consulta: { fechaDesde: string; fechaHasta: string; idAgencia: string }, page: number, pageSize: number) {
  const params: Record<string, string> = {
    fechaDesde: consulta.fechaDesde,
    fechaHasta: consulta.fechaHasta,
    page: String(page),
    pageSize: String(pageSize),
  }
  if (consulta.idAgencia) params.idAgencia = consulta.idAgencia
  return params
}

export interface ConsultaBalance {
  fechaDesde: string
  fechaHasta: string
  idAgencia: string
  nivel: number
}

/** Parámetros de CON09Balance: sin agencia = todas las del alcance */
export function armarParametrosBalance(consulta: ConsultaBalance) {
  const params: Record<string, string> = { fechaDesde: consulta.fechaDesde, fechaHasta: consulta.fechaHasta, nivel: String(consulta.nivel) }
  if (consulta.idAgencia) params.idAgencia = consulta.idAgencia
  return params
}

const NOMBRES_NIVEL: Record<number, string> = { 1: 'Elemento', 2: 'Grupo', 4: 'Cuenta', 6: 'Subcuenta' }

/** 4 → «Cuenta (4 dígitos)» */
export const etiquetaNivel = (nivel: number, traducir: (etiqueta: string) => string = etiqueta => etiqueta) =>
  `${traducir(NOMBRES_NIVEL[nivel] ?? 'Nivel')} (${nivel} ${traducir(nivel === 1 ? 'dígito' : 'dígitos')})`

/** Sangría de la fila según el nivel: 1 → 0, 2 → 1, 4 → 2, 6 → 3 */
export const sangriaNivel = (nivel: number) => (nivel <= 1 ? 0 : nivel <= 2 ? 1 : nivel <= 4 ? 2 : 3)

/** Si el rango del balance cabe en el mayor, el enlace lo lleva; si no, sólo la cuenta */
export function enlaceMayor(codigoCuenta: string, rango: { fechaDesde: string; fechaHasta: string }, maximoDias: number) {
  const params = new URLSearchParams({ cuenta: codigoCuenta })
  if (Object.keys(validarRango(rango.fechaDesde, rango.fechaHasta, maximoDias)).length === 0) {
    params.set('desde', rango.fechaDesde)
    params.set('hasta', rango.fechaHasta)
  }
  return `/contabilidad/mayor?${params.toString()}`
}

/** Rango que llega por la URL del mayor, sólo si es válido */
export function rangoDeUrl(desde: string | null, hasta: string | null, maximoDias: number) {
  if (!desde || !hasta) return undefined
  return Object.keys(validarRango(desde, hasta, maximoDias)).length === 0 ? { fechaDesde: desde, fechaHasta: hasta } : undefined
}

/** Qué no cuadra: la diferencia de débitos y créditos, o la de la ecuación contable */
export function descuadresBalance(t: { debitos: number; creditos: number; activo: number; pasivo: number; patrimonio: number; resultado: number }) {
  const redondear = (n: number) => Math.round(n * 100) / 100
  return {
    sumas: redondear(t.debitos - t.creditos),
    ecuacion: redondear(t.activo - (t.pasivo + t.patrimonio + t.resultado)),
  }
}
