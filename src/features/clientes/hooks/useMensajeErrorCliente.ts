import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'

const INSTRUCCIONES: Readonly<Partial<Record<string, Message>>> = {
  CLIENTE_NO_ENCONTRADO: 'Vuelve a la búsqueda y comprueba el documento del cliente.',
  EMAIL_DUPLICADO: 'Ese correo ya está registrado para este cliente. Revisa sus correos antes de agregar otro.',
  CAMBIO_MIXTO: 'Guarda los cambios de cada sección por separado.',
  RESPALDO_NO_APLICA: 'El respaldo solo se aplica a cambios de datos sensibles. Revisa los campos modificados.',
}

export function useMensajeErrorCliente() {
  const t = useTranslate()
  const localize = useTranslateKnown()

  return (error: unknown, mensajeAlternativo?: Message) => {
    const normalizado = toApiError(error)
    const instruccion = Object.hasOwn(INSTRUCCIONES, normalizado.code) ? INSTRUCCIONES[normalizado.code] : undefined
    if (instruccion) return t(instruccion)
    if (mensajeAlternativo && normalizado.status === null) return t(mensajeAlternativo)
    return localize(normalizado.message)
  }
}
