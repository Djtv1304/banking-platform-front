import { translate, type Message, type MessageValues } from '@/shared/i18n/catalog'

/** Usa caracteres Unicode como el contrato de backend; no cuenta espacios de borde. */
export function errorMotivoAcceso(
  motivo: string,
  t: (mensaje: Message, valores?: MessageValues) => string = (mensaje, valores) => translate('es', mensaje, valores),
): string | null {
  const limpio = motivo.trim()
  const cantidad = [...limpio].length
  if (cantidad < 10) {
    const faltan = 10 - cantidad
    return faltan === 1
      ? t('El motivo necesita al menos 10 caracteres. Falta 1 carácter.')
      : t('El motivo necesita al menos 10 caracteres. Faltan {n} caracteres.', { n: faltan })
  }
  if (cantidad > 160) return t('El motivo debe tener como máximo 160 caracteres.')
  if ([...limpio].some((caracter) => caracter.charCodeAt(0) < 32 || caracter.charCodeAt(0) === 127)) {
    return t('Escribe el motivo en una sola línea, sin caracteres de control.')
  }
  return null
}
