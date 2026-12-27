import { LOCALES, type Language } from '@/shared/i18n/language-store'

const FECHA_HORA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/
const SOLO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/

/** Fechas ISO al formato y la hora de Ecuador; sin zona, el backend las manda en UTC. Otro texto da `null`. */
export function formatearFechaIso(valor: string, idioma: Language = 'es'): string | null {
  const dia = SOLO_FECHA.exec(valor)
  if (dia && idioma === 'en') return `${dia[2]}/${dia[3]}/${dia[1]}`
  if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`
  if (!FECHA_HORA_ISO.test(valor)) return null
  const fecha = new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(valor) ? valor : `${valor}Z`)
  if (Number.isNaN(fecha.getTime())) return null
  return fecha.toLocaleString(LOCALES[idioma], { timeZone: 'America/Guayaquil', dateStyle: 'short', timeStyle: 'medium' })
}
