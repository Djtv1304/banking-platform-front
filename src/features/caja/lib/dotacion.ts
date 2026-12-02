import { z } from 'zod'

import type { TonoInsignia } from '@/shared/ui'

import {
  DENOMINACIONES_MAXIMAS,
  PIEZAS_MAXIMAS,
  type BovedaDotacion,
  type PiezaDotacion,
  type SolicitarDotacion,
  type SolicitudDotacion,
  type TipoDotacion,
} from '@/features/caja/api/caja.contract'

/*
 * Formulario de la solicitud de dotación (E7-02). Las cantidades por denominación siguen la misma
 * lógica que las operaciones de bóveda; es una copia propia de caja para no depender de los archivos
 * internos de otro módulo.
 */

const CANTIDAD = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 0 })
const MONTO = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

export const formatearCantidad = (valor: number) => CANTIDAD.format(valor)

/** «$20», «$1» o «25¢» */
export function etiquetaValor(valor: number) {
  if (valor > 0 && valor < 1) return `${Math.round(valor * 100)}¢`
  return Number.isInteger(valor) ? `$${CANTIDAD.format(valor)}` : MONTO.format(valor)
}

export const claveDenominacion = (idDenominacion: number) => `d${idDenominacion}`

export type Cantidades = Record<string, string>

/** «1.250» o «1250» → 1250; vacío → 0; cualquier otra cosa → null */
export function leerCantidad(texto: string | undefined) {
  const limpio = (texto ?? '').trim()
  if (limpio === '') return 0
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+)$/.test(limpio)) return null
  const cantidad = Number(limpio.replace(/[. ]/g, ''))
  return Number.isSafeInteger(cantidad) ? cantidad : null
}

/** Las piezas con cantidad, ordenadas por denominación: el desglose que espera el backend */
export function armarDesglose(cantidades: Cantidades): PiezaDotacion[] {
  return Object.entries(cantidades)
    .map(([clave, texto]) => ({ idDenominacion: Number(clave.slice(1)), cantidad: leerCantidad(texto) ?? 0 }))
    .filter((pieza) => Number.isInteger(pieza.idDenominacion) && pieza.idDenominacion > 0 && pieza.cantidad > 0)
    .sort((a, b) => a.idDenominacion - b.idDenominacion)
}

/** Total en dólares, sumado en centavos para no arrastrar errores de coma flotante */
export function totalDesglose(desglose: readonly PiezaDotacion[], valores: ReadonlyMap<number, number>) {
  const centavos = desglose.reduce((suma, pieza) => suma + pieza.cantidad * Math.round((valores.get(pieza.idDenominacion) ?? 0) * 100), 0)
  return centavos / 100
}

/** Denominaciones que piden más piezas de las que hay hoy en la bóveda */
export function piezasInsuficientes(desglose: readonly PiezaDotacion[], boveda: Pick<BovedaDotacion, 'denominaciones'>) {
  return desglose.filter(
    (pieza) => pieza.cantidad > (boveda.denominaciones.find((item) => item.idDenominacion === pieza.idDenominacion)?.cantidadActual ?? 0),
  )
}

/**
 * La primera dotación de la jornada es INICIAL y las siguientes, ADICIONAL. Una INICIAL que sigue
 * pendiente también cuenta: pedir otra INICIAL chocaría con ella al confirmar.
 */
export function tipoDotacionSiguiente(dotacionesRecibidas: number, solicitudes: readonly Pick<SolicitudDotacion, 'tipoDotacion' | 'estado'>[]): TipoDotacion {
  const inicialPendiente = solicitudes.some((item) => item.tipoDotacion === 'INICIAL' && item.estado === 'PENDIENTE')
  return dotacionesRecibidas === 0 && !inicialPendiente ? 'INICIAL' : 'ADICIONAL'
}

export const OBSERVACION_MAXIMA = 500

export interface DotacionForm {
  idBoveda: string
  autorizadoPor: string
  observacion: string
  cantidades: Cantidades
}

export const DOTACION_VACIA: DotacionForm = { idBoveda: '', autorizadoPor: '', observacion: '', cantidades: {} }

const idElegido = (valor: string) => (/^\d+$/.test(valor) && Number(valor) > 0 ? Number(valor) : null)

export const dotacionFormSchema = (tipoDotacion: TipoDotacion) =>
  z
    .object({
      idBoveda: z.string(),
      autorizadoPor: z.string(),
      observacion: z.string().trim().max(OBSERVACION_MAXIMA, `Máximo ${OBSERVACION_MAXIMA} caracteres.`),
      cantidades: z.record(z.string(), z.string()),
    })
    .superRefine((valor, ctx) => {
      if (idElegido(valor.idBoveda) === null) ctx.addIssue({ code: 'custom', path: ['idBoveda'], message: 'Elige la bóveda que entrega el efectivo.' })
      if (idElegido(valor.autorizadoPor) === null) {
        ctx.addIssue({ code: 'custom', path: ['autorizadoPor'], message: 'Elige el supervisor que confirmará la entrega.' })
      }
      let invalida = false
      for (const [clave, texto] of Object.entries(valor.cantidades)) {
        const cantidad = leerCantidad(texto)
        if (cantidad === null) {
          invalida = true
          ctx.addIssue({ code: 'custom', path: ['cantidades', clave], message: 'Solo números enteros.' })
        } else if (cantidad > PIEZAS_MAXIMAS) {
          invalida = true
          ctx.addIssue({ code: 'custom', path: ['cantidades', clave], message: `Máximo ${formatearCantidad(PIEZAS_MAXIMAS)} piezas.` })
        }
      }
      if (invalida) return
      const piezas = armarDesglose(valor.cantidades).length
      if (piezas === 0) ctx.addIssue({ code: 'custom', path: ['cantidades'], message: 'Ingresa cuántas piezas de cada denominación necesitas.' })
      if (piezas > DENOMINACIONES_MAXIMAS) {
        ctx.addIssue({ code: 'custom', path: ['cantidades'], message: `Máximo ${DENOMINACIONES_MAXIMAS} denominaciones por solicitud.` })
      }
    })
    .transform(
      (valor): SolicitarDotacion => ({
        idBoveda: idElegido(valor.idBoveda) as number,
        autorizadoPor: idElegido(valor.autorizadoPor) as number,
        tipoDotacion,
        desglose: armarDesglose(valor.cantidades),
        ...(valor.observacion ? { observacion: valor.observacion } : {}),
      }),
    )

export function nuevaClaveIdempotencia() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Misma clave para el mismo body (un reintento tras una respuesta perdida no duplica la solicitud) y
 * una nueva si cambió algo (es otra solicitud).
 */
export function claveParaEnvio(anterior: { firma: string; clave: string } | null, body: SolicitarDotacion) {
  const firma = JSON.stringify(body)
  return anterior && anterior.firma === firma ? anterior : { firma, clave: nuevaClaveIdempotencia() }
}

/** Errores por denominación del formulario (clave `d{id}`) */
export function erroresPorDenominacion(errores: object = {}): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errores).flatMap(([clave, error]) =>
      error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? [[clave, error.message]] : [],
    ),
  )
}

export const ESTADO_SOLICITUD: Record<string, { texto: string; tono: TonoInsignia }> = {
  PENDIENTE: { texto: 'Pendiente', tono: 'advertencia' },
  CONFIRMADA: { texto: 'Confirmada', tono: 'exito' },
  RECHAZADA: { texto: 'Rechazada', tono: 'peligro' },
  CADUCADA: { texto: 'Caducada', tono: 'neutro' },
}

export const estadoSolicitud = (estado: string) => ESTADO_SOLICITUD[estado] ?? { texto: estado, tono: 'neutro' as TonoInsignia }
