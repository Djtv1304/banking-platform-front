import type { Parametro } from '@/features/parametros/api/parametros.contract'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

export function usePresentacionParametro() {
  const idioma = useLanguage()
  const t = useTranslate()

  // Dates in the parameter contract represent calendar days, without a time or UTC offset.
  const format = new Intl.DateTimeFormat(LOCALES[idioma], { dateStyle: 'medium', timeZone: 'UTC' })
  const fechaCivil = (fecha: string) => format.format(new Date(fecha))

  const valorVisible = (tipo: Parametro['tipoDato'], valor: string) => {
    if (tipo === 'Booleano') {
      if (valor === 'true') return t('Activado')
      if (valor === 'false') return t('Desactivado')
    }
    return valor
  }

  return { fechaCivil, valorVisible }
}
