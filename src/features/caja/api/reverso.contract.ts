import { z } from 'zod'

import { DENOMINACIONES_MAXIMAS, piezaDotacionSchema } from '@/features/caja/api/caja.contract'
import { apiClient } from '@/shared/api'

/*
 * E7-08 (#405) · TRX-03 POST /transacciones/{idTransaccion}/reverso { motivo, desglose? } → 202
 * { idSolicitud, estado: 'Pendiente', requiereAprobacion: true } (Backend/app/modules/transacciones/reversos.py).
 * - Lo piden CAJERO o SUPERVISOR con el permiso `trx-reversar` y una jornada abierta, con dotación y sin cuadre,
 *   en la agencia de la operación (409 JORNADA_REQUERIDA). Otra persona con `trx-aprobar-reverso` lo aprueba en E0-08.
 * - Se reversan el depósito, el aporte a certificados, el retiro y la transferencia interna. La redención pagada
 *   y el pago de crédito en efectivo no (409 REVERSO_NO_SOPORTADO).
 * - Las operaciones en efectivo llevan el `desglose` con las piezas que realmente se entregan (reverso de un
 *   ingreso) o se reciben (reverso de un retiro), y su total debe ser el monto (422 DESGLOSE_REVERSO_INVALIDO).
 *   La transferencia no admite piezas (422 REVERSO_TRANSFERENCIA_SIN_EFECTIVO).
 * - No admite clave de idempotencia: una segunda solicitud de la misma transacción responde 409 SOLICITUD_YA_PENDIENTE.
 * - Al aprobarse aparece en la jornada del solicitante un movimiento REVERSO_DEPOSITO o REVERSO_RETIRO con el
 *   `idTransaccion` del espejo; su comprobante sale de GET /transacciones/{idEspejo}/comprobante (E7-07).
 * El pago de crédito (E9-09) comparte la ruta, pero lo reversa el supervisor al instante: está en `features/transacciones`.
 */

export const reversoEndpoint = (idTransaccion: number) => `/api/v1/transacciones/${idTransaccion}/reverso`

/** Transaccion.MotivoReverso admite 300 caracteres */
export const MOTIVO_REVERSO_MAX = 300

export const solicitudReversoSchema = z.object({
  motivo: z.string().trim().min(1).max(MOTIVO_REVERSO_MAX),
  codigoMotivo: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/).optional(),
  desglose: z.array(piezaDotacionSchema).min(1).max(DENOMINACIONES_MAXIMAS).optional(),
  /** PAR-I05 · Desde qué día deja de contar la operación; sin ella, desde hoy */
  fechaValor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})
export type SolicitudReverso = z.infer<typeof solicitudReversoSchema>

const motivosReversoSchema = z.array(z.object({ codigo: z.string(), nombre: z.string() }))

export async function consultarMotivosReverso(signal: AbortSignal) {
  const respuesta = await apiClient.get('/api/v1/transacciones/motivos-reverso', { signal })
  return motivosReversoSchema.parse(respuesta.data)
}

/**
 * Qué piezas mueve el reverso en la ventanilla de quien lo pide: `entrega` cuando devuelve un ingreso,
 * `recibe` cuando el cliente devuelve lo que retiró y `ninguna` en la transferencia.
 */
export type EfectivoReverso = 'entrega' | 'recibe' | 'ninguna'
