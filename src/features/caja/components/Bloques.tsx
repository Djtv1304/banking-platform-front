import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import type { ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button } from '@/shared/ui'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'

/* Piezas de las tarjetas de la ventanilla */

interface ErrorConReintento {
  error: unknown
  que: string
  cargando: boolean
  reintentar: () => void
  /** Sustituye el mensaje genérico de caja */
  mensaje?: string
}

export function ErrorBloque({ error, que, cargando, reintentar, mensaje }: ErrorConReintento) {
  const language = useLanguage()
  const t = useTranslate()
  return (
    <Aviso tono="error">
      {mensaje ?? mensajeErrorCaja(error, que, false, language)}
      <Button variant="outline" size="sm" disabled={cargando} onClick={reintentar} className="w-fit">
        <RefreshCw className={cn(cargando && 'animate-spin')} />
        {t('Reintentar')}
      </Button>
    </Aviso>
  )
}

export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="text-base font-semibold text-heading">{children}</dd>
    </div>
  )
}

export function Bloque({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
      <h2 id={id} className="text-lg font-semibold text-heading">
        {titulo}
      </h2>
      {children}
    </section>
  )
}
