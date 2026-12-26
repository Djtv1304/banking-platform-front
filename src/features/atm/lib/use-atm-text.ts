import { toApiError } from '@/shared/api'
import { isMessage } from '@/shared/i18n/catalog'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { formatearMonto as amount } from '@/features/atm/lib/acceso'
import { mensajeErrorRedes } from '@/features/atm/api/atm.api'

type Translate = ReturnType<typeof useTranslate>

// Only authored UI labels and closed contract values belong here.
export function useAtmText() {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const label = (value: string) => isMessage(value) ? t(value) : value
  const formatearMonto = (value: number | null | undefined) => amount(value, locale)
  return { t, label, locale, formatearMonto }
}

export function dateLabel(value: string | null | undefined, locale: string, withTime = false) {
  if (!value) return '—'
  // Ecuador wall time, without a zone. Keep the calendar day even outside Ecuador.
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return value
  const [, year, month, day] = match
  const date = locale === 'es-EC' ? match[0] : `${month}/${day}/${year}`
  return withTime ? date + value.replace('T', ' ').slice(10, 16) : date
}

const networkErrors = new Set(['ARCHIVO_YA_IMPORTADO', 'ARCHIVO_INVALIDO', 'RED_NO_ENCONTRADA', 'CUENTA_BANCO_INVALIDA', 'LIQUIDACION_YA_APLICADA'])

export function localError(error: unknown, action: string, present: typeof mensajeErrorRedes, t: Translate) {
  const api = toApiError(error)
  const source = present(error, action)
  if (present === mensajeErrorRedes && networkErrors.has(api.code ?? '') && isMessage(source)) return t(source)
  if (api.status === 403) return t('Tu rol no tiene permiso para {accion}.', { accion: action })
  if ((api.status === 404 || api.status === 429 || api.code === 'respuesta_invalida') && isMessage(source)) return t(source)
  return source
}
