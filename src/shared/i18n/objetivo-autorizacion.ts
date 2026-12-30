import type { Message, MessageValues } from '@/shared/i18n/catalog'
import { etiquetaTipo } from '@/shared/lib/tipos-transaccion'

/** El objetivo de una autorización llega como «1-Ejecucion_Retencion»: se muestra con sus nombres de negocio */
export function objetivoAutorizacion(idObjetivo: string, t: (mensaje: Message, valores?: MessageValues) => string) {
  const partes = /^([1-9])-(.+)$/.exec(idObjetivo)
  return partes ? `${t('Segmento {n}', { n: partes[1] })} · ${t(etiquetaTipo(partes[2]) as Message)}` : idObjetivo
}
