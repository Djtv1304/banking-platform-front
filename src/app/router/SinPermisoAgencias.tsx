import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso } from '@/shared/ui'

export function SinPermisoAgencias() {
  const t = useTranslate()
  return <Aviso tono="error">{t('No tienes permiso para administrar agencias.')}</Aviso>
}
