import { Badge } from '@/shared/ui'
import { IllustrationCard } from '@/features/auth/components/promo-slider/illustrations/IllustrationCard'
import { useTranslate } from '@/shared/i18n/use-translate'

const SETTINGS = [
  { title: 'Sesión en este equipo', detail: 'Vence sola a las 8 horas' },
  { title: 'Verificación en dos pasos', detail: 'App de autenticación' },
]

// Interruptor solo decorativo: la ilustración no es interactiva
function FakeSwitch() {
  return (
    <span className="flex h-5 w-9 shrink-0 items-center justify-end rounded-full bg-brand-amber p-0.5">
      <span className="size-4 rounded-full bg-white shadow-sm" />
    </span>
  )
}

export function SecuritySettingsIllustration() {
  const t = useTranslate()
  return (
    <IllustrationCard>
      <p className="text-sm font-semibold">{t('Seguridad')}</p>
      <p className="text-xs text-brand-slate">{t('Controla el acceso a tu puesto')}</p>

      <ul className="mt-3 divide-y divide-brand-border border-t border-brand-border">
        {SETTINGS.map(({ title, detail }) => (
          <li key={title} className="flex items-center justify-between gap-3 py-3">
            <span>
              <span className="block text-[13px] font-semibold">{title}</span>
              <span className="block text-xs text-brand-slate">{detail}</span>
            </span>
            <FakeSwitch />
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 pt-3">
          <span>
            <span className="block text-[13px] font-semibold">{t('Último ingreso')}</span>
            <span className="block text-xs text-brand-slate">{t('Hoy, 08:42 · Este navegador')}</span>
          </span>
          <Badge className="h-6 bg-brand-sky/30 px-2.5 text-brand-ink">{t('Fuiste tú')}</Badge>
        </li>
      </ul>
    </IllustrationCard>
  )
}
