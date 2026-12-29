import type { ReactNode } from 'react'

import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { Label } from '@/shared/ui'

export const SELECT = 'h-10 w-full rounded-lg border border-input bg-field px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Etiqueta, control y, debajo, el error o el texto de ayuda */
export function Campo({ id, etiqueta, ayuda, error, children }: { id: string; etiqueta: string; ayuda?: string; error?: string; children: ReactNode }) {
  const known = useTranslateKnown()
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {ayuda && !error && <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">{ayuda}</p>}
      {error && <p id={`${id}-error`} className="text-sm text-destructive">{known(error)}</p>}
    </div>
  )
}
