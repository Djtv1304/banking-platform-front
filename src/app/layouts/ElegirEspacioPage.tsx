import { Landmark, Settings2 } from 'lucide-react'
import { Link, Navigate } from 'react-router'

import { UserMenu } from '@/app/layouts/encabezado'
import { RUTA_CONSOLA } from '@/app/router/espacios'
import { AvisoInactividad, useAuthStore } from '@/features/auth'
import { useTranslate } from '@/shared/i18n/use-translate'
import { InstitucionDocumentTitle } from '@/shared/institucion'
import { LanguageMenu } from '@/shared/ui/language-menu'

const opcion = 'flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-6 text-left transition-colors hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

/** Tras el login: elige quien tiene la concesión de plataforma; los demás entran directo al core. */
export function ElegirEspacioPage() {
  const t = useTranslate()
  const concedido = useAuthStore((s) => s.user?.administradorPlataforma)
  const espacios = [
    { to: RUTA_CONSOLA, Icono: Settings2, titulo: t('Administración SaaS'), descripcion: t('Entidades y módulos contratados.') },
    { to: '/', Icono: Landmark, titulo: t('Core bancario'), descripcion: t('Operación diaria de la entidad.') },
  ]
  if (!concedido) return <Navigate to="/" replace />
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-shell p-4">
      <InstitucionDocumentTitle />
      <div className="fixed top-3 right-3 flex items-center gap-1 [&>button]:text-white [&>button:hover]:bg-white/10 [&>button:hover]:text-white">
        <LanguageMenu compacto />
        <UserMenu />
      </div>
      <h1 className="text-center text-2xl font-bold tracking-tight text-white">{t('¿Dónde quieres entrar?')}</h1>
      <ul className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
        {espacios.map(({ to, Icono, titulo, descripcion }) => (
          <li key={to} className="flex">
            <Link to={to} className={`${opcion} w-full`}>
              <span aria-hidden className="flex size-10 items-center justify-center rounded-lg bg-primary/15 text-link"><Icono className="size-5" /></span>
              <span className="font-semibold text-heading">{titulo}</span>
              <span className="text-sm text-muted-foreground">{descripcion}</span>
            </Link>
          </li>
        ))}
      </ul>
      <AvisoInactividad />
    </main>
  )
}
