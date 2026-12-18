import { z } from 'zod'

import { MOTIVO_REVERSO_MAX, type EfectivoReverso, type SolicitudReverso } from '@/features/caja/api/reverso.contract'
import type { MovimientoCaja } from '@/features/caja/api/caja.contract'
import { validarDesglose } from '@/features/caja/lib/efectivo'

/* E7-08 · Reglas de la solicitud de reverso, sin UI para probarlas aparte */

/** Tipos de TRX-01/02 que la ventanilla reversa y las piezas que mueven (transacciones/reversos.py, REVERSABLES) */
const POR_TIPO_TRANSACCION: Record<string, EfectivoReverso> = {
  Deposito: 'entrega',
  Aporte_Certificado: 'entrega',
  Retiro: 'recibe',
  Transferencia_Enviada: 'ninguna',
}

/** null: la ventanilla no reversa ese tipo (la redención pagada, el pago de crédito y los demás) */
export const efectivoDeTransaccion = (tipoTransaccion: string | null | undefined): EfectivoReverso | null =>
  (tipoTransaccion && POR_TIPO_TRANSACCION[tipoTransaccion]) || null

/**
 * Clasificación de efectivo para movimientos históricos sin tipo de transacción.
 */
const POR_MOVIMIENTO_CAJA: Record<string, EfectivoReverso> = { DEPOSITO: 'entrega', RETIRO: 'recibe' }

export const efectivoDeMovimiento = (codigo: string | null | undefined): EfectivoReverso | null =>
  (codigo && POR_MOVIMIENTO_CAJA[codigo.trim().toUpperCase()]) || null

export function efectivoReversible(
  movimiento: Pick<MovimientoCaja, 'tipoOperacion' | 'idTransaccionRelacionada' | 'estadoTransaccion' | 'tipoTransaccion'>,
  codigo: string | null,
) {
  if (movimiento.tipoOperacion === 'Reverso' || movimiento.idTransaccionRelacionada != null ||
      (movimiento.estadoTransaccion != null && movimiento.estadoTransaccion !== 'Completada')) return null
  return movimiento.tipoTransaccion ? efectivoDeTransaccion(movimiento.tipoTransaccion) : efectivoDeMovimiento(codigo)
}

/** El backend exige rol y permiso a la vez (aprobaciones/servicio.py, puede_solicitar) */
export const ROLES_SOLICITAR_REVERSO = ['CAJERO', 'SUPERVISOR'] as const
export const PERMISO_SOLICITAR_REVERSO = 'trx-reversar'

export function puedeSolicitarReverso(roles: readonly string[] | undefined, permisos: readonly string[] | undefined) {
  const conRol = (roles ?? []).some((rol) => (ROLES_SOLICITAR_REVERSO as readonly string[]).includes(rol.trim().toUpperCase()))
  return conRol && (permisos ?? []).includes(PERMISO_SOLICITAR_REVERSO)
}

const formulario = z.object({
  motivo: z.string(),
  cantidades: z.record(z.string(), z.string()),
})

export const REVERSO_VACIO: z.input<typeof formulario> = { motivo: '', cantidades: {} }

const MENSAJES_DESGLOSE: Record<Exclude<EfectivoReverso, 'ninguna'>, { vacio: string; noCoincide: string }> = {
  entrega: {
    vacio: 'Ingresa los billetes y monedas que devuelves al cliente.',
    noCoincide: 'El total del desglose debe ser el monto de la operación que se reversa.',
  },
  recibe: {
    vacio: 'Ingresa los billetes y monedas que el cliente devuelve.',
    noCoincide: 'El total del desglose debe ser el monto de la operación que se reversa.',
  },
}

/** El monto no se escribe: es el de la operación original. Sin efectivo no se envía `desglose` */
export function formularioReversoSchema(monto: number, efectivo: EfectivoReverso, valores: ReadonlyMap<number, number>) {
  return formulario.transform((campos, ctx): SolicitudReverso => {
    const motivo = campos.motivo.trim()
    if (motivo.length === 0) ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Escribe el motivo del reverso.' })
    else if (motivo.length > MOTIVO_REVERSO_MAX) {
      ctx.addIssue({ code: 'custom', path: ['motivo'], message: `Usa hasta ${MOTIVO_REVERSO_MAX} caracteres.` })
    }
    if (efectivo === 'ninguna') return { motivo }
    const desglose = validarDesglose(ctx, campos.cantidades, Math.round(monto * 100), valores, MENSAJES_DESGLOSE[efectivo])
    return { motivo, desglose }
  })
}

export const tituloDesgloseReverso = (efectivo: Exclude<EfectivoReverso, 'ninguna'>) =>
  efectivo === 'entrega' ? 'Efectivo que devuelves' : 'Efectivo que recibes'
