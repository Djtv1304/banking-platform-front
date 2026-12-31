import { Landmark } from 'lucide-react'

import { motivoNivel, organoCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Badge } from '@/shared/ui'

/** Lo que resolvió el backend. Un dato ausente (versión anterior o servicio que no lo envía) no se muestra. */
type Props = {
  etiqueta: string
  nivel?: number
  firmas?: number
  ponderacion?: number
  organos?: string[]
  motivos?: string[]
  /** Lo reunido hasta ahora; solo se conoce al registrar una decisión */
  reunido?: { firmas: number; ponderacion?: number }
}

function Medida({ titulo, reunido, requerido }: { titulo: string; reunido?: number; requerido: number }) {
  const t = useTranslate()
  return <div className="grid content-start gap-1 rounded-xl border border-border bg-card p-3">
    <dt className="text-sm text-muted-foreground">{titulo}</dt>
    <dd className="text-2xl font-bold text-heading tabular-nums">{reunido == null ? requerido : `${reunido} ${t('de')} ${requerido}`}</dd>
    {reunido != null && <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, requerido > 0 ? reunido / requerido * 100 : 100)}%` }} />
    </div>}
  </div>
}

export function ExigenciasAprobacion({ etiqueta, nivel, firmas, ponderacion, organos, motivos, reunido }: Props) {
  const t = useTranslate()
  return <div role="group" aria-label={etiqueta} className="grid min-w-0 grid-cols-1 gap-4 rounded-2xl border border-primary/40 bg-background p-3 sm:p-4">
    {organos && <div className="flex items-center gap-3">
      <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-link"><Landmark className="size-5" /></span>
      <dl className="min-w-0"><dt className="text-sm text-muted-foreground">{t('Órgano que aprueba')}</dt>
        <dd className="text-lg font-semibold break-words text-heading">{organos.length
          ? organos.map(codigo => organoCredito(t, codigo)).join(` ${t('o')} `) : t('Aprobadores con el nivel requerido')}</dd></dl>
    </div>}
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
      {nivel != null && <Medida titulo={t('Nivel requerido')} requerido={nivel} />}
      {firmas != null && <Medida titulo={reunido ? t('Firmas reunidas') : t('Firmas conjuntas requeridas')} reunido={reunido?.firmas} requerido={firmas} />}
      {ponderacion != null && <Medida titulo={reunido?.ponderacion != null ? t('Ponderación reunida') : t('Ponderación requerida')} reunido={reunido?.ponderacion} requerido={ponderacion} />}
    </dl>
    {firmas != null && ponderacion != null && <p className="text-sm text-muted-foreground">{t('Se deben cumplir las firmas y la ponderación. Cada persona aporta una sola firma.')}</p>}
    {!!motivos?.length && <div className="grid gap-2">
      <p className="text-sm text-muted-foreground">{t('Motivos del nivel exigido')}</p>
      <ul className="flex flex-wrap gap-2">{motivos.map(codigo => <li key={codigo}>
        <Badge variant="outline" className="h-auto min-h-6 px-2.5 text-left whitespace-normal">{motivoNivel(t, codigo)}</Badge>
      </li>)}</ul>
    </div>}
  </div>
}
