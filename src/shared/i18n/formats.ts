import { LOCALES, type Language } from '@/shared/i18n/language-store'

export function formatCurrency(language: Language, amount: number, currency: string, digits?: number) {
  return new Intl.NumberFormat(LOCALES[language], {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount)
}

/** Fecha sin hora (`AAAA-MM-DD`): el día no cambia con la zona del navegador */
export function formatDate(language: Language, iso: string) {
  return new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
}

/** «14 oct 2026, 17:15», siempre en hora de Ecuador; si no es una fecha válida se muestra tal cual */
export function formatDateTime(language: Language, iso: string) {
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? iso : new Intl.DateTimeFormat(LOCALES[language], {
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
    timeZone: 'America/Guayaquil',
  }).format(fecha)
}

export function horaYFechaEcuador(language: Language, instante: number) {
  const timeZone = 'America/Guayaquil'
  const locale = LOCALES[language]
  return {
    hora: new Intl.DateTimeFormat(locale, { timeZone, timeStyle: 'medium', hourCycle: 'h23' }).format(instante),
    fecha: new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'long' }).format(instante),
  }
}

export function monthName(language: Language, index: number) {
  return new Intl.DateTimeFormat(LOCALES[language], { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2000, index, 1)))
}
