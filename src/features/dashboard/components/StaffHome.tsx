import { Link } from 'react-router'
import { Search, UserPlus, WalletCards, type LucideIcon } from 'lucide-react'

import { PendientesInicio } from '@/features/aprobaciones'
import { CLIENTES_ROLES, permiteFuncion, formatRol, hasAnyRole, permiteSeccion, PERMISOS, useAuthStore, usePermisos, type Permiso } from '@/features/auth'
import { cn } from '@/shared/lib'
import { Badge } from '@/shared/ui'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import type { Message } from '@/shared/i18n/catalog'

const QUICK_ACTIONS: { label: Message; Icon: LucideIcon; to: string; funcion?: string; roles?: readonly string[]; permiso?: Permiso }[] = [
  { label: 'Registrar cliente', Icon: UserPlus, to: '/registrar-cliente', funcion: 'clientes.registrar', permiso: PERMISOS.clientesEditar },
  { label: 'Buscar cliente', Icon: Search, to: '/clientes-busqueda', funcion: 'clientes.consultar', roles: CLIENTES_ROLES.consultar },
  { label: 'Apertura de cuenta', Icon: WalletCards, to: '/cuentas/abrir', funcion: 'cuentas.abrir', permiso: PERMISOS.cuentasAbrir },
]

const cardClassName = 'rounded-2xl border border-border bg-card'
const actionClassName =
  'flex flex-col items-start gap-3 rounded-xl border border-border bg-panel p-4 text-left text-sm font-semibold text-heading transition-colors hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'


export function StaffHome() {
  const language = useLanguage()
  const t = useTranslate()
  const translateKnown = useTranslateKnown()
  const today = new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'es-EC', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
  const user = useAuthStore((state) => state.user)
  const permisos = usePermisos()
  if (!user) return null

  const firstName = user.nombre.split(' ')[0] || user.email
  const acciones = QUICK_ACTIONS.filter(
    (action) => action.funcion && user.autorizacion?.activa
      ? permiteFuncion(user.autorizacion, action.funcion, false)
      : (!action.roles || hasAnyRole(user.roles, action.roles)) && (!action.permiso || permisos.includes(action.permiso))
        && permiteSeccion(action.to, user.accesosSecciones),
  )

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <section className={cn(cardClassName, 'flex flex-wrap items-center gap-x-6 gap-y-2 px-6 py-5')}>
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight text-heading">{t('Hola, {nombre}', { nombre: firstName })}</h1>
          <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase">
            {today}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {user.roles.map((role) => (
            <Badge key={role} className="h-6 bg-info/30 px-2.5 text-foreground">
              {translateKnown(formatRol(role))}
            </Badge>
          ))}
        </div>
      </section>

      {acciones.length > 0 && (
        <section aria-labelledby="accesos-rapidos" className={cn(cardClassName, 'p-6')}>
          <h2 id="accesos-rapidos" className="font-semibold text-heading">{t('Accesos rápidos')}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {acciones.map(({ label, Icon, to }) => (
              <Link key={label} to={to} className={actionClassName}>
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-link">
                  <Icon className="size-[18px]" />
                </span>
                {t(label)}
              </Link>
            ))}
          </div>
        </section>
      )}

      <PendientesInicio />
    </div>
  )
}
