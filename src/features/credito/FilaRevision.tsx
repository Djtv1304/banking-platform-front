import { ChevronRight } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

import { Button } from '@/shared/ui'

/** Elemento de una bandeja de aprobación: abre su detalle al lado o debajo */
export function FilaRevision({ titulo, detalle, estado, elegida, disabled, abrir }: {
  titulo: string
  detalle: string
  estado?: ReactNode
  elegida: boolean
  disabled?: boolean
  abrir: () => void
}) {
  return <li><Button type="button" variant="outline" aria-pressed={elegida} disabled={disabled} onClick={abrir}
    className="h-auto w-full justify-between gap-3 rounded-xl px-4 py-3 text-left whitespace-normal aria-pressed:border-primary aria-pressed:bg-primary/10">
    <span className="grid min-w-0 gap-1">
      <span className="font-semibold break-words text-heading">{titulo} </span>
      <span className="text-sm font-normal text-muted-foreground">{detalle}</span>
      {estado && <span className="text-xs font-normal text-muted-foreground"> {estado}</span>}
    </span>
    <ChevronRight aria-hidden className="shrink-0 text-muted-foreground" />
  </Button></li>
}

/** Detalle de lo elegido. Recibe el foco: en pantallas pequeñas queda debajo de la lista. */
export function DetalleRevision({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => panel.current?.focus(), [])
  return <div ref={panel} tabIndex={-1} role="group" aria-label={etiqueta}
    className="grid min-w-0 scroll-mt-24 grid-cols-1 content-start gap-5 outline-none sm:rounded-2xl sm:border sm:border-border sm:p-5">{children}</div>
}

/** Pareja título y valor de los resúmenes de crédito */
export function DatoCredito({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <div className="grid min-w-0 content-start gap-1">
    <dt className="text-sm text-muted-foreground">{titulo}</dt>
    <dd className="font-medium break-words text-heading tabular-nums">{children}</dd>
  </div>
}
