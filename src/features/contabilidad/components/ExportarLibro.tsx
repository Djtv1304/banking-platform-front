import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useMutation } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useId } from 'react'

import { usePermisos } from '@/features/auth'
import { FORMATOS_LIBRO, type FormatoLibro } from '@/features/contabilidad/api/libros.contract'
import { MENSAJE_FALTA_ORG_EXPORTAR, mensajeErrorExportacion } from '@/features/contabilidad/lib/libros'
import { toApiError } from '@/shared/api'
import { Button } from '@/shared/ui'

interface ExportarLibroProps {
  /** Descarga el libro con los filtros de la consulta en pantalla */
  exportar: (formato: FormatoLibro) => Promise<void>
  /** Aclaración sobre qué entra en el archivo, si difiere de lo que se ve */
  nota?: string
}

/** #455 · Botones para bajar el libro en CSV o PDF; el backend exige además el permiso org-exportar */
export function ExportarLibro({ exportar, nota }: ExportarLibroProps) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const id = useId()
  const faltaPermiso = !usePermisos().includes('organizacionExportar')
  const exportacion = useMutation({ mutationFn: exportar })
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
            {exportacion.isPending && exportacion.variables === formato ? t('Preparando…') : t('Exportar {formato}', { formato: formato.toUpperCase() })}
          </Button>
        ))}
      </div>
      {ayuda && <p id={`${id}-ayuda`} className="text-xs text-muted-foreground sm:text-right">{ayuda}</p>}
      {exportacion.isError && (
        <p role="alert" className="text-sm text-destructive sm:text-right">{mensajeErrorExportacion(toApiError(exportacion.error), traducir)}</p>
      )}
    </div>
  )
}
