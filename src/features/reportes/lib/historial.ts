import type { Language } from '@/shared/i18n/language-store'
import type { TonoInsignia } from '@/shared/ui'
import type { ReporteCatalogo } from '@/features/reportes/api/reportes.contract'
import { formatearFechaIso } from '@/features/reportes/lib/fechas'

/** Ven las ejecuciones de todos; el resto, solo las suyas. El alcance lo aplica el backend. */
export const HISTORIAL_COMPLETO_ROLES: readonly string[] = ['ADMIN', 'AUDITOR']

const TONOS: Record<string, TonoInsignia> = { Exitoso: 'exito', Rechazado: 'advertencia', Fallido: 'peligro' }
export const tonoResultado = (resultado: string): TonoInsignia => TONOS[resultado] ?? 'neutro'

export const etiquetaFormato = (formato: string) => (formato === 'Vista' ? 'Vista previa' : formato)

/** Los filtros llegan como texto JSON, ya enmascarados y cortados a 1000 caracteres: si no se pueden leer, van tal cual. */
export function describirFiltros(filtros: string, reporte?: Pick<ReporteCatalogo, 'filtros'>, idioma: Language = 'es'): string {
  let valores: unknown
  try {
    valores = JSON.parse(filtros)
  } catch {
    return filtros.trim() || '—'
  }
  if (typeof valores !== 'object' || valores === null || Array.isArray(valores)) return filtros
  const partes = Object.entries(valores).flatMap(([nombre, valor]) => {
    if (valor === null || valor === '') return []
    const etiqueta = reporte?.filtros.find((f) => f.nombre === nombre)?.etiqueta ?? nombre
    const texto = typeof valor === 'object' ? JSON.stringify(valor) : String(valor)
    return [`${etiqueta}: ${formatearFechaIso(texto, idioma) ?? texto}`]
  })
  return partes.join(' · ') || '—'
}

export const rangoInvalido = (desde: string, hasta: string) => desde !== '' && hasta !== '' && hasta < desde
