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

const dosDigitos = (n: number) => String(n).padStart(2, '0')

/** Del primer día del mes hasta hoy, en la fecha local */
export function rangoMesActual(hoy = new Date()) {
  const anio = hoy.getFullYear()
  const mes = dosDigitos(hoy.getMonth() + 1)
  return { fechaDesde: `${anio}-${mes}-01`, fechaHasta: `${anio}-${mes}-${dosDigitos(hoy.getDate())}` }
}

export const esDebito = (tipo: string) => tipo.trim().toUpperCase() === 'DEBITO'

export const MENSAJE_LIBROS_NO_DISPONIBLE = 'Los libros contables todavía no están disponibles en el servidor.'

const MENSAJES: Record<string, string> = {
  RANGO_REQUERIDO: 'Indica la fecha inicial y la final.',
  RANGO_INVALIDO: 'La fecha final no puede ser anterior a la inicial.',
  RANGO_EXCEDIDO: 'El rango de fechas es demasiado largo. Acórtalo e inténtalo de nuevo.',
  NIVEL_INVALIDO: 'El nivel debe ser 1, 2, 4 o 6 dígitos.',
  CUENTA_NO_ENCONTRADA: 'La cuenta ya no existe en el plan de cuentas.',
  AGENCIA_OPERATIVA_REQUERIDA: 'Solo puedes consultar los movimientos de tu agencia.',
  ACCESO_EXCLUSIVO_MATRIZ: 'Selecciona la agencia matriz para consultar los libros contables.',
}

export function mensajeErrorLibros(error: ApiError) {
  if (esNoDisponible(error)) return MENSAJE_LIBROS_NO_DISPONIBLE
  if (MENSAJES[error.code]) return MENSAJES[error.code]
  if (error.status === 403) return 'Tu rol no tiene acceso a los libros contables.'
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
