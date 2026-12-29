import type { UnidadSerie } from '@/features/parametros/api/series.contract'
import { usePresentacionParametro } from '@/features/parametros/hooks/usePresentacionParametro'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage } from '@/shared/i18n/use-translate'

/** Fechas y valores de una serie en el idioma de la sesión */
export function usePresentacionSerie() {
  const locale = LOCALES[useLanguage()]
  const { fechaCivil } = usePresentacionParametro()
  const numero = new Intl.NumberFormat(locale, { maximumFractionDigits: 8 })
  const porcentaje = new Intl.NumberFormat(locale, { style: 'unit', unit: 'percent', maximumFractionDigits: 8 })
  const instante = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' })

  return {
    fecha: fechaCivil,
    momento: (iso: string) => instante.format(new Date(iso)),
    valor: (valor: number, unidad: UnidadSerie) => (unidad === 'PORCENTAJE' ? porcentaje : numero).format(valor),
  }
}
