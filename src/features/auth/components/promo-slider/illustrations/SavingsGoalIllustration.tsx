import { TrendingUp } from 'lucide-react'

import { Badge } from '@/shared/ui'
import { IllustrationCard } from '@/features/auth/components/promo-slider/illustrations/IllustrationCard'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { formatCurrency } from '@/shared/i18n/formats'

const STATS = [
  { label: 'Meta mensual', value: '25' },
  { label: 'Llevas', value: '16' },
]

export function SavingsGoalIllustration() {
  const t = useTranslate()
  const language = useLanguage()
  return (
    <div className="relative pb-12">
      <IllustrationCard>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-brand-slate">{t('Avance del mes')}</p>
          <Badge className="h-6 bg-brand-sky/30 px-2.5 text-brand-ink">64 %</Badge>
        </div>
        <p className="mt-2 text-lg font-semibold">{t('Aperturas del mes')}</p>
        <p className="mt-3 flex items-baseline gap-1.5">
          <span className="text-[28px] leading-tight font-bold tracking-tight">16</span>
          <span className="text-[13px] text-brand-slate">{t('de 25')}</span>
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-brand-mist">
          <div className="h-full w-[64%] rounded-full bg-brand-amber" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {STATS.map(({ label, value }) => (
            <div key={label} className="rounded-xl bg-brand-mist/60 px-3.5 py-3">
              <p className="text-xs text-brand-slate">{label}</p>
              <p className="mt-0.5 text-sm font-semibold">{value}</p>
            </div>
          ))}
        </div>
      </IllustrationCard>

      <div className="absolute right-0 bottom-0 flex w-[82%] items-center gap-3 rounded-xl bg-brand-navy p-3.5 text-white shadow-xl shadow-black/25 ring-1 ring-white/10">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
          <TrendingUp className="size-4 text-brand-sky" />
        </span>
        <span>
          <span className="block text-sm font-semibold">{t('Simulador de crédito')}</span>
          <span className="block text-xs text-white/70">{t('{monto} · 12 cuotas', { monto: formatCurrency(language, 2000, 'USD', 0) })}</span>
        </span>
      </div>
    </div>
  )
}
