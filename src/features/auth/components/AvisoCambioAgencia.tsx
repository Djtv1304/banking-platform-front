import { TriangleAlert } from 'lucide-react'

import { useEstadoAccesos } from '@/features/auth/store/estado-accesos.store'
import { Button } from '@/shared/ui'
import { useTranslate } from '@/shared/i18n/use-translate'

/**
 * La agencia cambió en otra pestaña. No tapa la pantalla: la persona puede copiar lo que escribió
 * antes de recargar. Mientras tanto el servidor rechaza lo que se intente guardar desde aquí.
 */
export function AvisoCambioAgencia() {
  const t = useTranslate()
  const agenciaCambiada = useEstadoAccesos((estado) => estado.agenciaCambiada)
  if (!agenciaCambiada) return null
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-primary bg-primary/15 px-4 py-2 text-sm text-foreground sm:px-6 print:hidden">
      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 basis-64">
        <strong className="font-semibold">{t('Cambió tu agencia de trabajo.')}</strong>{' '}
        {t('Para guardar, recarga la página: lo que no hayas guardado aquí se perderá.')}
      </p>
      <Button size="sm" onClick={() => window.location.reload()}>{t('Recargar página')}</Button>
    </div>
  )
}
