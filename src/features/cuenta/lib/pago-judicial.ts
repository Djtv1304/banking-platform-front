import { mensajePropio, toApiError } from '@/shared/api'
import { PERMISO_PAGO_JUDICIAL, SIN_CONFIRMAR_PAGO_JUDICIAL } from '@/features/cuenta/api/retenciones.api'
import { leerArchivo, type ArchivoCliente } from '@/features/clientes/api/archivos'

/* E7-16 · Reglas del pago por orden judicial sin UI. La decisión es del backend (pago_retencion.py): aquí solo se
 * ofrece la acción donde tiene sentido y se explican sus rechazos. */

interface RetencionPagable {
  remanente: string
  tipoRetencion: string
  estado: string
  origen: string
}

/** Solo una orden judicial activa y manual; el backend vuelve a validar vigencia, monto y saldo */
export const admitePagoJudicial = (retencion: RetencionPagable, permisos: readonly string[] | undefined, cumplimiento: boolean) =>
  cumplimiento && centavosJudiciales(retencion.remanente) > 0n && (permisos ?? []).includes(PERMISO_PAGO_JUDICIAL)
  && retencion.tipoRetencion === 'OrdenJudicial' && retencion.estado === 'Activa' && retencion.origen === 'Manual'

export function centavosJudiciales(importe: string) {
  const [entero, fraccion = ''] = importe.split('.')
  return BigInt(entero + fraccion.padEnd(2, '0'))
}

/** La referencia se escribe de nuevo: el backend la compara con el documento de la orden */
export function errorPagoJudicial(numeroDestino: string, referencia: string) {
  if (!numeroDestino.trim()) return 'Ingresa el número de la cuenta de destino.'
  const texto = referencia.trim()
  if (!texto) return 'Ingresa la referencia de la orden judicial.'
  return texto.length > 60 ? 'La referencia tiene como máximo 60 caracteres.' : null
}

export async function huellaEvidenciaJudicial(idCliente: number, archivo: ArchivoCliente) {
  const { blob } = await leerArchivo(idCliente, archivo)
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

const NO_HABILITADO = 'El pago por orden judicial todavía no está habilitado en la institución. No se registró nada.'
const NO_CONFIGURADO = ['PAGO_JUDICIAL_NO_CONFIGURADO', 'CONFIGURACION_INCOMPLETA', 'OPERACION_NO_CONFIGURADA']

export function solicitudJudicialPorRevisar(error: unknown) {
  const { code, status } = toApiError(error)
  if (NO_CONFIGURADO.includes(code)) return false
  return code === SIN_CONFIRMAR_PAGO_JUDICIAL || code === 'SOLICITUD_YA_PENDIENTE' || status === null || status >= 500
}

const MENSAJES: Record<string, string> = {
  PAGO_JUDICIAL_NO_DISPONIBLE: 'El pago no está disponible. Consulta Aprobaciones antes de volver a intentarlo.',
  PAGO_JUDICIAL_NO_CONFIGURADO: NO_HABILITADO,
  CONFIGURACION_INCOMPLETA: NO_HABILITADO,
  OPERACION_NO_CONFIGURADA: NO_HABILITADO,
  MISMA_CUENTA: 'La cuenta de destino debe ser distinta de la cuenta retenida.',
  RETENCION_NO_JUDICIAL: 'Solo una retención por orden judicial se paga desde aquí.',
  REFERENCIA_JUDICIAL_INVALIDA: 'La referencia no coincide con el documento de la orden judicial.',
  BENEFICIARIO_INVALIDO: 'El beneficiario indicado no es titular de la cuenta de destino.',
  EVIDENCIA_INVALIDA: 'Selecciona una instrucción distinta, vigente y limpia del titular.',
  RETENCION_NO_VIGENTE: 'La retención ya no está vigente. Actualiza la lista.',
  RETENCION_REQUIERE_REVISION: 'El monto retenido no coincide con la orden o con el saldo de la cuenta: requiere revisión antes de pagarse.',
  DIA_CERRADO: 'El día contable ya está cerrado. Solicita el pago el siguiente día hábil.',
  SOLICITUD_DESACTUALIZADA: 'La retención cambió mientras se preparaba la solicitud. Actualiza la lista y vuelve a intentarlo.',
  SOLICITUD_YA_PENDIENTE: 'La retención ya tiene una solicitud pendiente (pago o liberación). Consúltala en Aprobaciones.',
  RETENCION_NO_ENCONTRADA: 'La retención ya no existe. Actualiza la lista.',
  AGENCIA_REQUERIDA: 'Elige tu agencia de trabajo antes de solicitar el pago.',
  [SIN_CONFIRMAR_PAGO_JUDICIAL]: 'No pudimos confirmar si la solicitud quedó registrada. Consulta Aprobaciones antes de volver a intentarlo.',
}

export function mensajeErrorPagoJudicial(error: unknown, localize: (source: string) => string = source => source) {
  const e = toApiError(error)
  if (MENSAJES[e.code]) return localize(MENSAJES[e.code])
  if (e.status === 403) return localize('Tu rol no puede solicitar pagos por orden judicial.')
  if (e.status === null || e.status >= 500) return localize(MENSAJES[SIN_CONFIRMAR_PAGO_JUDICIAL])
  // El destino que no admite créditos u otro rechazo trae su detalle
  return mensajePropio(e) ? localize(e.message) : e.message
}
