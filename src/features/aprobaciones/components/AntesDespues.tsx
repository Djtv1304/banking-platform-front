import type { ReactNode } from 'react'
import { useTranslate } from '@/shared/i18n/use-translate'

export function AntesDespues({ children, etiqueta }: { children: ReactNode; etiqueta?: string }) {
  const t = useTranslate()
  return <dl aria-label={etiqueta ?? t('Comparación del estado anterior y el cambio propuesto')}
    className="grid divide-y divide-border rounded-xl border border-border bg-card text-card-foreground sm:grid-cols-2 sm:divide-x sm:divide-y-0">
    {children}
  </dl>
}
