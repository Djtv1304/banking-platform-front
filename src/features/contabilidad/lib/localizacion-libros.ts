import { formatCurrency } from '@/shared/i18n/formats'
import { LOCALES, type Language } from '@/shared/i18n/language-store'

/** Términos contables distintos de homónimos del catálogo de productos. */
export const creditoContable = (language: Language) => language === 'en' ? 'Credit' : 'Crédito'
export const importeLibro = (language: Language, valor: number) => formatCurrency(language, valor, 'USD')

/** Fecha de negocio sin desplazamiento de zona horaria; conserva valores no reconocidos. */
export function fechaLibro(language: Language, iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(iso)
  if (!match) return iso
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return iso
  return new Intl.DateTimeFormat(LOCALES[language], { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(date)
}
