import { Button } from '@/shared/ui'
import { refreshSession } from '@/features/auth/session'
import { useEstadoAccesos } from '@/features/auth/store/estado-accesos.store'
import { useTranslate } from '@/shared/i18n/use-translate'

export function EstadoActualizacionAccesos() {
  const t = useTranslate()
  const fallo = useEstadoAccesos((s) => s.fallo)
  if (!fallo) return null
  return <div role="status" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
    {t('No pudimos actualizar tus accesos.')}
    <Button variant="outline" size="sm" onClick={() => void refreshSession()}>{t('Reintentar actualización')}</Button>
  </div>
}
