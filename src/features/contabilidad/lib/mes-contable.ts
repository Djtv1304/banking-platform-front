import { LOCALES, type Language } from '@/shared/i18n/language-store'
/* Mes contable: el período que se cierra (E4-07) */

export interface Mes {
  anio: number
  /** 1 a 12 */
  mes: number
}

const formatoMes = (language: Language) => new Intl.DateTimeFormat(LOCALES[language], { timeZone: 'UTC', month: 'long', year: 'numeric' })

/** Mes de una fecha `YYYY-MM-DD` */
export const mesDeFecha = (iso: string): Mes => ({ anio: Number(iso.slice(0, 4)), mes: Number(iso.slice(5, 7)) })

/** Avanza (o retrocede, con un número negativo) esa cantidad de meses */
export function sumarMeses({ anio, mes }: Mes, cantidad: number): Mes {
  const total = anio * 12 + (mes - 1) + cantidad
  return { anio: Math.floor(total / 12), mes: (total % 12) + 1 }
}

export const esMismoMes = (a: Mes, b: Mes) => a.anio === b.anio && a.mes === b.mes

/** «noviembre de 2026» */
export const formatearMes = ({ anio, mes }: Mes, language: Language = 'es') => formatoMes(language).format(new Date(Date.UTC(anio, mes - 1, 1)))
