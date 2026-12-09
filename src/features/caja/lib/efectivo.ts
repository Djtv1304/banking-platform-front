import type { z } from 'zod'

import { armarDesglose, leerCantidad, totalDesglose } from '@/features/boveda'
import { DENOMINACIONES_MAXIMAS, PIEZAS_MAXIMAS } from '@/features/caja/api/caja.contract'

/* Reglas del efectivo que comparten el depósito (E7-03) y el retiro (E7-04) en la ventanilla */

interface MensajesDesglose {
  vacio: string
  noCoincide: string
}

/**
 * Valida las piezas del formulario contra el catálogo y el monto, y devuelve el desglose que se envía.
 * Los errores quedan en `cantidades` (general) o en `cantidades.<clave>` (una denominación).
 */
export function validarDesglose(
  ctx: z.RefinementCtx,
  cantidades: Record<string, string>,
  montoCentavos: number | null,
  valores: ReadonlyMap<number, number>,
  mensajes: MensajesDesglose,
) {
  let cantidadesValidas = true
  for (const [clave, texto] of Object.entries(cantidades)) {
    const cantidad = leerCantidad(texto)
    if (cantidad === null || cantidad > PIEZAS_MAXIMAS) {
      cantidadesValidas = false
      ctx.addIssue({ code: 'custom', path: ['cantidades', clave], message: 'Ingresa un entero entre 0 y 100.000.' })
    }
  }
  const desglose = armarDesglose(cantidades)
  if (!cantidadesValidas) return desglose
  const error = (message: string) => ctx.addIssue({ code: 'custom', path: ['cantidades'], message })
  if (desglose.length === 0) error(mensajes.vacio)
  else if (desglose.length > DENOMINACIONES_MAXIMAS) error('Usa hasta 30 denominaciones.')
  else if (desglose.some(({ idDenominacion }) => !valores.has(idDenominacion))) {
    error('Revisa el desglose con las denominaciones disponibles.')
  } else if (montoCentavos && Math.round(totalDesglose(desglose, valores) * 100) !== montoCentavos) {
    error(mensajes.noCoincide)
  }
  return desglose
}

/** El contrato de CAJ-09 y CAJ-11 admite exactamente doce caracteres alfanuméricos. */
export function nuevoRegistroUnico() {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => alfabeto[byte % 32]).join('')
}

export const TIPO_DOCUMENTO = /^[A-Za-z0-9]{1,10}$/
export const NUMERO_DOCUMENTO = /^[A-Za-z0-9]{3,20}$/
