import { Download } from 'lucide-react'

import { Button } from '@/shared/ui'
import type { FormatoExportacion } from '@/features/reportes/api/reportes.contract'
import { formatosDisponibles } from '@/features/reportes/lib/filtros'

interface BotonExportarProps {
  formatos: readonly string[]
  deshabilitado?: boolean
  exportando?: boolean
  onExportar: (formato: FormatoExportacion) => void
}

/** Botones de exportación limitados únicamente a los formatos ofrecidos por el reporte. */
export function BotonExportar({ formatos, deshabilitado = false, exportando = false, onExportar }: BotonExportarProps) {
  const disponibles = formatosDisponibles(formatos)
  if (disponibles.length === 0) return null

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
          Exportar {formato}
        </Button>
      ))}
    </div>
  )
}
