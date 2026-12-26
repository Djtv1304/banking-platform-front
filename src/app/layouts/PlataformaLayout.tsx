import { Landmark } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'

import { BajandoPantalla, HeaderUser, UserMenu } from '@/app/layouts/encabezado'
import { RUTA_CONSOLA } from '@/app/router/espacios'
import { AvisoInactividad, EstadoActualizacionAccesos } from '@/features/auth'
import { cn } from '@/shared/lib'
import { useTranslate } from '@/shared/i18n/use-translate'
import { InstitucionDocumentTitle } from '@/shared/institucion'
import { LanguageMenu } from '@/shared/ui/language-menu'

/** Layout de la consola de administración SaaS; no comparte menú ni selector de agencia con el core. */
export function PlataformaLayout() {
  const t = useTranslate()
  return (
    <div className="flex h-svh flex-col bg-panel">
      <InstitucionDocumentTitle pagina={t('Administración SaaS')} />
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-3 py-2 sm:px-6">
        <span className="font-bold tracking-tight text-heading">{t('Administración SaaS')}</span>
        <nav aria-label={t('Secciones')} className="flex gap-1">
          <NavLink
            to={RUTA_CONSOLA}
            className={({ isActive }) => cn(
              'flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
              isActive ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Landmark className="size-4" aria-hidden="true" />
            {t('Entidades')}
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center sm:gap-1">
          <EstadoActualizacionAccesos />
          <HeaderUser />
          <div className="md:ml-3"><LanguageMenu compacto /></div>
          <UserMenu />
        </div>
      </header>
      <BajandoPantalla />
      <main className="relative flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <Outlet />
      </main>
      <AvisoInactividad />
    </div>
  )
}
