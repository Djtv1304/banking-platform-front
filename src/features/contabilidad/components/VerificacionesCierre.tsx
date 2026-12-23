import { useTranslate } from '@/shared/i18n/use-translate'
import { InsigniaEstado } from '@/shared/ui'
import type { PasoCierre } from '@/features/contabilidad/api/cierre-diario.contract'
import { ESTADO_PASO } from '@/features/contabilidad/lib/cierre-diario'

/** Verificaciones de un cierre, diario o mensual, con el resultado de cada una */
export function VerificacionesCierre({ pasos }: { pasos: readonly PasoCierre[] }) {
  const t = useTranslate()
  return (
    <ul aria-label={t("Verificaciones del cierre")} className="divide-y divide-border rounded-xl border border-border">
      {pasos.map((paso) => (
        <li key={paso.codigo} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
          <div className="min-w-48 flex-1">
            <p className="font-medium text-heading">{paso.nombre}</p>
            <p className="text-sm text-muted-foreground">{paso.detalle}</p>
          </div>
          <InsigniaEstado tono={ESTADO_PASO[paso.estado].tono}>{paso.estado === 'OK' ? t('Correcto') : paso.estado === 'FALLIDO' ? t('Bloquea') : t('No disponible') }</InsigniaEstado>
        </li>
      ))}
    </ul>
  )
}
