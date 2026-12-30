import { useExportacion } from '@/features/aprobaciones/useExportacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Download } from 'lucide-react'
import { useId } from 'react'

import { usePermisos } from '@/features/auth'
import { FORMATOS_LIBRO, type FormatoLibro } from '@/features/contabilidad/api/libros.contract'
import { MENSAJE_FALTA_ORG_EXPORTAR } from '@/features/contabilidad/lib/libros'
import { Button } from '@/shared/ui'

interface ExportarLibroProps {
  recurso: string
  /** Descarga el libro con los filtros de la consulta en pantalla */
  exportar: (formato: FormatoLibro, signal: AbortSignal) => Promise<void>
  /** Aclaración sobre qué entra en el archivo, si difiere de lo que se ve */
  nota?: string
}

/** #455 · Botones para bajar el libro en CSV o PDF; el backend exige además el permiso org-exportar */
export function ExportarLibro({ recurso, exportar, nota }: ExportarLibroProps) {
  const t = useTranslate()

  const id = useId()
  const faltaPermiso = !usePermisos().includes('organizacionExportar')
  const exportacion = useExportacion({
    recurso: faltaPermiso ? undefined : recurso, formato: f => f,
    mutationFn: exportar })
  const ayuda = faltaPermiso ? t(MENSAJE_FALTA_ORG_EXPORTAR) : nota

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        {FORMATOS_LIBRO.map(formato => (
          <Button
            key={formato}
            type="button"
            variant="outline"
            size="sm"
            disabled={faltaPermiso || exportacion.isPending}
            aria-describedby={ayuda ? `${id}-ayuda` : undefined}
            onClick={() => exportacion.mutate(formato)}
          >
            <Download aria-hidden />
            {exportacion.ocupado && exportacion.variables === formato ? t('Preparando…') : t('Exportar {formato}', { formato: formato.toUpperCase() })}
          </Button>
        ))}
      </div>
      {ayuda && <p id={`${id}-ayuda`} className="text-xs text-muted-foreground sm:text-right">{ayuda}</p>}
      {exportacion.aviso}
    </div>
  )
}
