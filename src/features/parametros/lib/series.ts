import { z } from 'zod'

import { SIN_CONFIRMAR_SERIE } from '@/features/parametros/api/series.api'
import {
  FECHA_MINIMA_SERIE,
  MAX_VALORES_CARGA,
  type PeriodicidadSerie,
  type UnidadSerie,
  type ValorNuevo,
  type ValorSerie,
} from '@/features/parametros/api/series.contract'
import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'

export const ETIQUETA_UNIDAD: Record<UnidadSerie, Message> = { PORCENTAJE: 'Porcentaje', INDICE: 'Índice' }
export const ETIQUETA_PERIODICIDAD: Record<PeriodicidadSerie, Message> = {
  DIARIA: 'Diaria',
  SEMANAL: 'Semanal',
  MENSUAL: 'Mensual',
  TRIMESTRAL: 'Trimestral',
  SEMESTRAL: 'Semestral',
  ANUAL: 'Anual',
}

export interface ErrorLinea {
  /** Ausente si el problema es de la carga entera */
  linea?: number
  mensaje: Message
}

export interface LecturaValores {
  valores: ValorNuevo[]
  errores: ErrorLinea[]
}

// La fecha va primero: así una coma después de ella separa, y dentro del valor es decimal
const LINEA = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})[\s;,]+([^\s;,].*)$/
const VALOR = /^-?\d{1,10}(\.\d{1,8})?$/
const fechaReal = z.iso.date()

function aIso(fecha: string): string | null {
  const [dia, mes, anio] = fecha.split('/')
  const iso = anio ? `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}` : fecha
  return fechaReal.safeParse(iso).success && iso >= FECHA_MINIMA_SERIE ? iso : null
}

function leerLinea(linea: string, unidad: UnidadSerie, hoy: string): ValorNuevo | Message {
  const partes = LINEA.exec(linea)
  if (!partes) return 'Escribe la fecha y el valor.'
  const fecha = aIso(partes[1])
  if (!fecha) return 'Fecha inválida.'
  if (fecha > hoy) return 'La fecha no puede ser posterior a hoy.'
  const conSigno = unidad === 'PORCENTAJE' && partes[2].endsWith('%')
  const numero = (conSigno ? partes[2].slice(0, -1) : partes[2]).trim()
  // Con los dos separadores no se sabe cuál es el decimal: se rechaza en vez de adivinar
  const valor = numero.includes('.') ? numero : numero.replace(',', '.')
  if (!VALOR.test(valor)) return 'Escribe el valor sin separador de miles y con hasta ocho decimales.'
  if (unidad === 'INDICE' && Number(valor) <= 0) return 'El índice debe ser mayor que cero.'
  return { fecha, valor }
}

/** Lee una fecha y un valor por línea, como se pegan desde una hoja de cálculo */
export function leerValores(texto: string, unidad: UnidadSerie, hoy: string): LecturaValores {
  const valores: ValorNuevo[] = []
  const errores: ErrorLinea[] = []
  const fechas = new Set<string>()
  texto.split(/\r?\n/).forEach((cruda, indice) => {
    const linea = cruda.trim()
    // La primera línea sin números es el encabezado de la hoja
    if (!linea || (indice === 0 && !/\d/.test(linea))) return
    const leida = leerLinea(linea, unidad, hoy)
    if (typeof leida === 'string') errores.push({ linea: indice + 1, mensaje: leida })
    else if (fechas.has(leida.fecha)) errores.push({ linea: indice + 1, mensaje: 'La fecha está repetida.' })
    else {
      fechas.add(leida.fecha)
      valores.push(leida)
    }
  })
  if (valores.length === 0 && errores.length === 0) errores.push({ mensaje: 'Escribe al menos un valor.' })
  if (valores.length > MAX_VALORES_CARGA) errores.push({ mensaje: 'Carga hasta 400 valores por vez.' })
  return { valores, errores }
}

export interface Reemplazo {
  fecha: string
  antes: number
  despues: number
}

/** Fechas de la carga que ya tienen otro valor */
export function reemplazos(nuevos: readonly ValorNuevo[], vigentes: readonly ValorSerie[]): Reemplazo[] {
  const actuales = new Map(vigentes.filter((v) => v.vigente).map((v) => [v.fecha, v.valor]))
  return nuevos.flatMap(({ fecha, valor }) => {
    const antes = actuales.get(fecha)
    const despues = Number(valor)
    return antes === undefined || antes === despues ? [] : [{ fecha, antes, despues }]
  })
}

export const VALOR_YA_REGISTRADO = 'VALOR_YA_REGISTRADO'

const MENSAJES: Readonly<Record<string, Message>> = {
  SERIE_DUPLICADA: 'Ya hay una serie con ese código.',
  SERIE_NO_ENCONTRADA: 'La serie no existe.',
  SERIES_NO_DISPONIBLES: 'Las series de índices todavía no están habilitadas.',
  FECHA_REPETIDA: 'La fecha está repetida.',
  FECHA_FUERA_DE_RANGO: 'La fecha no puede ser posterior a hoy.',
  INDICE_NO_POSITIVO: 'El índice debe ser mayor que cero.',
  RANGO_INVALIDO: 'La fecha final no puede ser anterior a la inicial.',
}

export type AccionSerie = 'consultar' | 'crear' | 'cargar'

const SIN_CONFIRMAR: Record<Exclude<AccionSerie, 'consultar'>, Message> = {
  crear: 'No pudimos confirmar si la serie se creó. Revisa la lista antes de repetir.',
  cargar: 'No pudimos confirmar la carga. Puedes repetirla: los valores iguales no se duplican.',
}

export function mensajeErrorSerie(error: unknown, accion: AccionSerie, traducir: (texto: string) => string): string {
  const e = toApiError(error)
  if (MENSAJES[e.code]) return traducir(MENSAJES[e.code])
  if (accion !== 'consultar' && (e.code === SIN_CONFIRMAR_SERIE || e.status === null || e.status >= 500)) return traducir(SIN_CONFIRMAR[accion])
  // Un servidor sin PAR-I03 no conoce la ruta
  if (e.status === 404) return traducir(MENSAJES.SERIES_NO_DISPONIBLES)
  if (accion !== 'consultar' && e.code === 'SIN_PERMISO') return traducir('No tienes permiso para este cambio. Las series oficiales las cambia el administrador de plataforma.')
  if (e.status === 403) return traducir(accion === 'consultar' ? 'Tu rol no puede consultar las tasas e índices.' : 'Las tasas e índices solo se cambian desde la agencia Matriz.')
  return traducir(e.message)
}
