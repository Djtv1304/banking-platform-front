import { z } from 'zod'

import type { TonoInsignia } from '@/shared/ui'
import { armarDesglose, formatearCantidad, leerCantidad, nuevaClaveIdempotencia, type Cantidades } from '@/features/boveda'

import {
  DENOMINACIONES_MAXIMAS,
  PIEZAS_MAXIMAS,
  type BovedaDotacion,
  type PiezaDotacion,
  type SolicitarDotacion,
  type SolicitudDotacion,
  type TipoDotacion,
} from '@/features/caja/api/caja.contract'

/* Formulario de la solicitud de dotación (E7-02): las piezas se leen y suman como en bóveda */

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

/** Id de una opción de un `<select>`; `null` si no se eligió */
export const idElegido = (valor: string) => (/^\d+$/.test(valor) && Number(valor) > 0 ? Number(valor) : null)

/**
 * Piezas de un formulario de efectivo de la ventanilla: enteros, hasta PIEZAS_MAXIMAS por denominación y
 * hasta DENOMINACIONES_MAXIMAS denominaciones. Con `vacio`, además exige al menos una pieza.
 */
export function validarPiezas(cantidades: Cantidades, ctx: z.RefinementCtx, vacio?: string) {
  let invalida = false
  for (const [clave, texto] of Object.entries(cantidades)) {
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
  const piezas = armarDesglose(cantidades).length
  if (vacio && piezas === 0) ctx.addIssue({ code: 'custom', path: ['cantidades'], message: vacio })
  if (piezas > DENOMINACIONES_MAXIMAS) ctx.addIssue({ code: 'custom', path: ['cantidades'], message: `Máximo ${DENOMINACIONES_MAXIMAS} denominaciones.` })
}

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
      validarPiezas(valor.cantidades, ctx, 'Ingresa cuántas piezas de cada denominación necesitas.')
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

/**
 * Misma clave para el mismo body (un reintento tras una respuesta perdida no duplica la solicitud) y
 * una nueva si cambió algo (es otra solicitud).
 */
export function claveParaEnvio(anterior: { firma: string; clave: string } | null, body: SolicitarDotacion) {
  const firma = JSON.stringify(body)
  return anterior && anterior.firma === firma ? anterior : { firma, clave: nuevaClaveIdempotencia() }
}

export const ESTADO_SOLICITUD: Record<string, { texto: string; tono: TonoInsignia }> = {
  PENDIENTE: { texto: 'Pendiente', tono: 'advertencia' },
  CONFIRMADA: { texto: 'Confirmada', tono: 'exito' },
  RECHAZADA: { texto: 'Rechazada', tono: 'peligro' },
  CADUCADA: { texto: 'Caducada', tono: 'neutro' },
}

export const estadoSolicitud = (estado: string) => ESTADO_SOLICITUD[estado] ?? { texto: estado, tono: 'neutro' as TonoInsignia }

/** Las solicitudes pendientes de todas las jornadas, la más antigua primero (se atiende por orden de llegada) */
export function pendientesPorConfirmar(listas: readonly (readonly SolicitudDotacion[] | undefined)[]) {
  return listas
    .flatMap((lista) => lista ?? [])
    .filter((item) => item.estado === 'PENDIENTE')
    .sort((a, b) => a.fechaSolicitud.localeCompare(b.fechaSolicitud) || a.idSolicitud - b.idSolicitud)
}

/** Solo las bóvedas activas (estado «A») pueden entregar o recibir efectivo */
export const bovedasActivas = (bovedas: readonly BovedaDotacion[] | undefined) =>
  (bovedas ?? []).filter((item) => item.estado.trim().toUpperCase() === 'A')
