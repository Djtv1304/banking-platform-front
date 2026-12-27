import { presentarReporte } from '@/features/reportes/lib/presentacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'

import { cn } from '@/shared/lib'
import type { ReporteCatalogo } from '@/features/reportes/api/reportes.contract'
import { agruparReportesPorModulo } from '@/features/reportes/lib/filtros'

interface ListaReportesProps {
  reportes: readonly ReporteCatalogo[]
  codigoSeleccionado?: string
}

/** Lista de reportes autorizados agrupados por módulo; solo el código viaja en la ruta. */
export function ListaReportes({ reportes, codigoSeleccionado }: ListaReportesProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const grupos = agruparReportesPorModulo(reportes)

  // Agrupar por los valores originales: el idioma no altera el orden ni fusiona módulos.
  const visibles = grupos.map(({ modulo, reportes }) => {
    const elementos = reportes.map(reporte => presentarReporte(idioma, reporte))
    const encabezado = elementos.every(item => item.modulo === elementos[0].modulo) ? elementos[0].modulo : modulo
    return { modulo, encabezado, reportes: elementos }
  })

  return (
    <nav aria-label={t('Catálogo de reportes')} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4">
      {visibles.map(({ modulo, encabezado, reportes: items }) => (
        <div key={modulo} className="flex flex-col gap-1.5">
          <h2 className="px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{encabezado}</h2>
          <ul className="flex flex-col gap-1">
            {items.map((reporte) => {
              const activo = reporte.codigo === codigoSeleccionado
              return (
                <li key={reporte.codigo}>
                  <Link
                    to={`/reportes/${encodeURIComponent(reporte.codigo)}`}
                    aria-current={activo ? 'page' : undefined}
                    className={cn(
                      'flex flex-col rounded-xl px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                      activo
                        ? 'bg-primary/10 font-medium text-heading'
                        : 'text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{reporte.nombre}</span>
                    <span className="text-xs text-muted-foreground">{reporte.codigo}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
