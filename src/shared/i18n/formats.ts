import { LOCALES, type Language } from '@/shared/i18n/language-store'

export function formatCurrency(language: Language, amount: number, currency: string, digits?: number) {
  return new Intl.NumberFormat(LOCALES[language], {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount)
}

export function monthName(language: Language, index: number) {
  return new Intl.DateTimeFormat(LOCALES[language], { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2000, index, 1)))
}
