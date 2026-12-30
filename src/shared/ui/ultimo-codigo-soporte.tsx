import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'
import { X } from 'lucide-react'

import { fijarUltimoError, suscribirUltimoError, ultimoError } from '@/shared/api/ultimo-error'
import { useTranslate } from '@/shared/i18n/use-translate'
import { CodigoSoporte } from '@/shared/ui/codigo-soporte'

/**
 * E0-13: el código de soporte de la última operación rechazada, lo muestre o no la pantalla.
 * Se quita al cerrarlo, al cambiar de página o cuando la siguiente escritura sale bien.
 */
export function UltimoCodigoSoporte() {
  const t = useTranslate()
  const error = useSyncExternalStore(suscribirUltimoError, ultimoError, ultimoError)
  const { pathname } = useLocation()
  useEffect(() => () => fijarUltimoError(null), [pathname])
  if (!error) return null
  return (
    <div role="status" className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground shadow-lg print:hidden">
      <div className="flex flex-col gap-1">
        <span>{t('La operación no se completó.')}</span>
        <CodigoSoporte error={error} />
      </div>
      <button type="button" aria-label={t('Cerrar')} onClick={() => fijarUltimoError(null)} className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}
