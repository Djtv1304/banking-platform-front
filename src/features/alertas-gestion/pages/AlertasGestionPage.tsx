import { useSearchParams } from 'react-router'

import { hasAnyRole, useAuthStore } from '@/features/auth'
import { ROLES_EDITAR_REGLAS, ROLES_TODAS } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { BandejaAlertas } from '@/features/alertas-gestion/components/BandejaAlertas'
import { ReglasGestion } from '@/features/alertas-gestion/components/ReglasGestion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'

/** NOT-I04 · Alertas de gestión: bandeja para cualquier usuario interno; reglas para ADMIN y SUPERVISOR. El servidor decide. */
export function AlertasGestionPage() {
  const t = useTranslate()
  const roles = useAuthStore((state) => state.user?.roles) ?? []
  const veTodas = hasAnyRole(roles, ROLES_TODAS)
  const [url, setUrl] = useSearchParams()
  const vista = veTodas && url.get('vista') === 'reglas' ? 'reglas' : 'alertas'

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Alertas de gestión')}</h1>
        <p className="text-muted-foreground">
          {veTodas
            ? t('Situaciones que alguien debe revisar, quién está a cargo y las reglas que las detectan. Fechas en hora de Ecuador.')
            : t('Situaciones a tu cargo que debes revisar. Fechas en hora de Ecuador.')}
        </p>
      </div>
      {veTodas && (
        <div role="tablist" aria-label={t('Secciones de Alertas de gestión')} className="inline-flex w-fit gap-1 rounded-2xl border border-border bg-field p-1">
          {([['alertas', 'Alertas'], ['reglas', 'Reglas']] as const).map(([id, texto]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={id === vista}
              onClick={() => setUrl(id === 'reglas' ? { vista: id } : {})}
              className={cn(
                'h-10 rounded-xl px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring',
                id === vista ? 'bg-card text-heading shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(texto)}
            </button>
          ))}
        </div>
      )}
      {vista === 'reglas' ? <ReglasGestion puedeEditar={hasAnyRole(roles, ROLES_EDITAR_REGLAS)} /> : <BandejaAlertas veTodas={veTodas} />}
    </div>
  )
}
