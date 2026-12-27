import { useTranslate } from '@/shared/i18n/use-translate'
import { Download } from 'lucide-react'

import { hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import { Button } from '@/shared/ui'
import type { FormatoExportacion } from '@/features/reportes/api/reportes.contract'
import { formatosDisponibles } from '@/features/reportes/lib/filtros'

interface BotonExportarProps {
  formatos: readonly string[]
  deshabilitado?: boolean
  exportando?: boolean
  onExportar: (formato: FormatoExportacion) => void
}

/** Formatos ofrecidos por el reporte; como los demás listados, exportar exige además org-exportar. */
export function BotonExportar({ formatos, deshabilitado = false, exportando = false, onExportar }: BotonExportarProps) {
  const t = useTranslate()
  const puedeExportar = hasPermission(usePermisos(), PERMISOS.organizacionExportar)
  const disponibles = formatosDisponibles(formatos)
  if (!puedeExportar || disponibles.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-2">
      {disponibles.map((formato) => (
        <Button
          key={formato}
          type="button"
          variant="outline"
          disabled={deshabilitado || exportando}
          onClick={() => onExportar(formato)}
        >
          <Download aria-hidden className="size-4" />
          {t('Exportar {formato}', { formato })}
        </Button>
      ))}
    </div>
  )
}
