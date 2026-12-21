import { isMessage, translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'

/** Los mensajes de validación son propios y se traducen al renderizar para conservar el borrador. */
export function localizarValidacionCaja(mensaje: string | undefined, language: Language): string | undefined {
  if (mensaje === undefined || language === 'es') return mensaje
  if (isMessage(mensaje)) return translate(language, mensaje)
  const maximo = /^Máximo (.+) (caracteres|denominaciones|piezas)\.$/.exec(mensaje)
  if (maximo) {
    const unidad = maximo[2] === 'caracteres' ? 'characters' : maximo[2] === 'denominaciones' ? 'denominations' : 'pieces'
    return `Maximum ${maximo[1]} ${unidad}.`
  }
  const hasta = /^Usa hasta (\d+) caracteres\.$/.exec(mensaje)
  if (hasta) return `Use up to ${hasta[1]} characters.`
  const monto = /^(El aporte supera el tope\. Puedes recibir hasta|El primer aporte es de al menos|Las piezas deben sumar lo que contaste:) (.+)\.$/.exec(mensaje)
  if (monto) {
    const texto = monto[1].startsWith('El aporte') ? 'The contribution exceeds the limit. You can receive up to' : monto[1].startsWith('El primer') ? 'The first contribution is at least' : 'The pieces must add up to your count:'
    return `${texto} ${monto[2]}.`
  }
  return mensaje
}

export function localizarErroresPiezas(errores: Record<string, string>, language: Language): Record<string, string> {
  return Object.fromEntries(Object.entries(errores).map(([id, mensaje]) => [id, localizarValidacionCaja(mensaje, language) ?? mensaje]))
}
