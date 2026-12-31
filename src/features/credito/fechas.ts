import { z } from 'zod'

import { useLanguage } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'

const iso = z.iso.date()

/** Fecha completa y no anterior a la mínima; las fechas ISO se ordenan como texto. */
export const fechaAdmitida = (valor: string, minima = '') => iso.safeParse(valor).success && valor >= minima

export function diaSiguiente(valor: string) {
  const dia = new Date(`${valor}T00:00:00Z`)
  dia.setUTCDate(dia.getUTCDate() + 1)
  return dia.toISOString().slice(0, 10)
}

/** «31/12/2026» en español; en inglés, con el mes escrito para no confundir día y mes. */
export function useFechaCorta() {
  const language = useLanguage()
  return (valor: string) => language === 'es' ? valor.split('-').reverse().join('/')
    : new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${valor}T00:00:00Z`))
}
