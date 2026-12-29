import { z } from 'zod'

import { toApiError } from '@/shared/api'

/** `hoy` es la fecha de Ecuador: una autorización no rige hacia atrás */
export function autorizacionSchema(hoy: string) {
  return z.object({
    segmento: z.string().regex(/^[1-5]$/, 'Elige el segmento.'),
    codigoTransaccion: z.string().min(1, 'Elige la transacción'),
    permitida: z.enum(['si', 'no'], 'Elige si se autoriza o se suspende.'),
    vigenteDesde: z.iso.date('Ingresa una fecha válida.').refine((v) => v >= hoy, 'La autorización no puede regir desde una fecha anterior a hoy.'),
    motivo: z.string().trim().min(1, 'Escribe el motivo.').max(300, 'Usa 300 caracteres como máximo.')
      .refine((valor) => [...valor].every((c) => c.charCodeAt(0) > 0x1f && c.charCodeAt(0) !== 0x7f), 'Escribe en una sola línea.'),
  })
}
export type AutorizacionForm = z.infer<ReturnType<typeof autorizacionSchema>>

const MENSAJES: Record<string, string> = {
  VIGENCIA_PASADA: 'La autorización no puede regir desde una fecha anterior a hoy.',
  ACTIVIDAD_INVALIDA: 'La transacción elegida no existe.',
}

/** Texto del front para un rechazo conocido; sin él manda el del backend */
export function mensajeCodigoAutorizacion(codigo: string | null) {
  if (codigo === 'SOLICITUD_DESACTUALIZADA') return 'La autorización de esta operación cambió desde que se pidió la solicitud. Recházala o cancélala y pide una nueva.'
  return codigo ? MENSAJES[codigo] : undefined
}

export function mensajeAutorizacion(error: unknown) {
  const api = toApiError(error)
  if (api.status === 403) return 'No tienes permiso para registrar autorizaciones.'
  return mensajeCodigoAutorizacion(api.code) ?? api.message
}
