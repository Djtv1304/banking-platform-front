import { NotificacionesAprobaciones, useAccesosAprobaciones } from '@/features/aprobaciones'
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet, useLocation, useNavigation } from 'react-router'
import {
  Building2,
  LogOut,
  Moon,
  PanelLeft,
  Sun,
} from 'lucide-react'

import { AvisoCambioAgencia, EstadoActualizacionAccesos, AvisoInactividad, obtenerContextoAgencias, SelectorAgencia, formatRol, formatRoles, hasAnyRole, signOut, useAccessProfile, useAuthStore, usePermisos } from '@/features/auth'
import { ALERTAS_ROLES, listarAlertas } from '@/features/auditoria'
import { getVisibleSections, type NavItem } from '@/app/navigation/navigation'
import { usePestanas } from '@/features/seguridad'
import { cn } from '@/shared/lib'
import { useThemeStore } from '@/shared/theme'
import { useAgencias } from '@/features/catalogos'
import { InstitucionDocumentTitle, useInstitucion } from '@/shared/institucion'
import {
  Aviso,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { LanguageMenu } from '@/shared/ui/language-menu'

const SIDEBAR_STORAGE_KEY = 'enquocoop-sidebar-collapsed'

function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY)
    return saved ? saved === 'true' : window.innerWidth < 1024
  })

  useEffect(() => localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed)), [collapsed])

  return [collapsed, () => setCollapsed((value) => !value)] as const
}

// Layout exclusivo para usuarios autenticados (lo protege RequireAuth en el router)
/** Los módulos de caja, ATM y auditoría son en español: encabezado y menú no siguen el idioma del navegador. */
export function DashboardLayout() {
  const { pathname } = useLocation()
  const enEspanol = /^\/(?:caja|atm|auditoria)(?:\/|$)/i.test(pathname)
  return (
    <TranslationScope.Provider value={enEspanol ? 'es' : null}>
      <DashboardLayoutInner />
    </TranslationScope.Provider>
  )
}

function DashboardLayoutInner() {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const { nombre, sitioWeb } = useInstitucion()
  const [collapsed, toggleCollapsed] = useSidebarCollapsed()
  const { pathname, state } = useLocation()
  const contenido = useRef<HTMLElement>(null)
  const roles = useAuthStore((state) => state.user?.roles)
  const permisos = usePermisos()
  const accesos = useAuthStore((state) => state.user?.accesosSecciones)
  const autorizacion = useAuthStore((state) => state.user?.autorizacion)
  // Si la configuración no llega (error o tabla sin crear) se usa el menú por defecto
  const pestanas = usePestanas(Boolean(roles?.length) && !autorizacion?.activa).data
  const aprobaciones = useAccesosAprobaciones()
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const esAdminMatriz = hasAnyRole(roles ?? [], ALERTAS_ROLES) && Boolean(contexto.data?.agenciaEsMatriz)
  const alertasNuevas = useQuery({
    queryKey: ['auditoria', 'alertas', 'conteo'],
    queryFn: () => listarAlertas({ estado: 'Nueva', page: 1, pageSize: 1 }),
    enabled: esAdminMatriz,
    gcTime: 0,
    refetchInterval: 60_000,
    retry: false,
  })
  const plataforma = useAuthStore((state) => state.user?.administradorPlataforma)
  const sections = getVisibleSections(useAccessProfile(), roles ?? [], permisos, pestanas && Object.fromEntries(pestanas.map((p) => [p.pestana, p.roles])), accesos, { aprobaciones: aprobaciones.data?.puedeVer ?? false, matriz: contexto.data?.agenciaEsMatriz ?? false, plataforma }, autorizacion)
    const translatedPage = /^\/aprobaciones(?:\/[^/]+)?\/?$/i.test(pathname) || /^\/(?:parametros|organizacion\/historial-parametros)(?:\/[^/]+)?\/?$/i.test(pathname) || ['/catalogos', '/organizacion/agencias', '/organizacion/entidad', '/organizacion/directorios', '/plataforma/entidades'].includes(pathname.replace(/\/$/, '')) || pathname === '/' || /^\/usuarios(?:\/[^/]+)?\/?$/i.test(pathname) || /^\/(?:registrar-cliente|clientes-busqueda(?:\/[^/]+)?|seguridad\/(?:pestanas|roles))\/?$/i.test(pathname)
  const currentPage = sections
    .flatMap((section) => section.items.map((item) => ({ ...item, sectionTitle: section.title })))
    .filter(({ to, end }) => (end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)))
    // La más específica gana: en /cuentas/abrir es «Abrir cuenta», no «Consultar cuentas»
    .reduce<(NavItem & { sectionTitle?: string }) | undefined>(
      (best, item) => (!best || item.to.length > best.to.length ? item : best),
      undefined,
    )

  return (
    <div className="flex h-svh bg-panel print:block print:h-auto print:bg-white">
      <InstitucionDocumentTitle pagina={currentPage && localize(currentPage.label)} />
      <a
        href="#contenido"
        // Sin cambiar la dirección: el enrutador lo tomaría como una navegación
        onClick={(event) => {
          event.preventDefault()
          contenido.current?.focus()
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:ring-3 focus:ring-ring/50 focus:outline-none print:hidden"
      >
        {t('Saltar al contenido')}
      </a>
      <aside
        className={cn(
          'flex shrink-0 flex-col print:hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200',
          collapsed ? 'w-16' : 'w-[min(15rem,35vw)] sm:w-60',
        )}
      >
        <div className={cn('flex h-14 items-center gap-2 px-3', collapsed ? 'justify-center' : 'justify-between')}>
          {!collapsed && (
            <span className="flex min-w-0 items-center gap-2.5 pl-1">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
              <span className="truncate text-[17px] font-bold tracking-tight text-heading" title={nombre}>
                {sitioWeb ? (
                  <a href={sitioWeb} target="_blank" rel="noopener noreferrer" title={t('Sitio web de {v1}', { v1: nombre })}>{nombre}</a>
                ) : nombre}
              </span>
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleCollapsed}
            aria-label={t(collapsed ? 'Expandir menú' : 'Contraer menú')}
            title={t(collapsed ? 'Expandir menú' : 'Contraer menú')}
            className="size-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
          >
            <PanelLeft className="size-[18px]" />
          </Button>
        </div>

        <nav aria-label={t('Secciones')} className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
          {sections.map((section, index) => (
            <div key={section.title ?? index} className="flex flex-col gap-0.5">
              {section.title &&
                (collapsed ? (
                  <hr className="mx-2 my-3 border-sidebar-border" />
                ) : (
                  <p className="mt-5 mb-1 px-2.5 text-xs font-medium text-muted-foreground">{localize(section.title)}</p>
                ))}
              {section.items.map(({ to, label, Icon, end, enPreparacion }) => (
                <NavLink
                  key={to}
                  to={to}
                  // Con el menú abierto el nombre sale del texto visible; plegado sólo queda el icono
                  aria-label={
                    !collapsed ? undefined : to === '/aprobaciones'
                      ? t('Aprobaciones: {v1} pendientes para mí', { v1: aprobaciones.data?.pendientesParaMi ?? 0 })
                      : to === '/auditoria/alertas' && alertasNuevas.data
                        ? t('Alertas de seguridad: {v1} nuevas', { v1: alertasNuevas.data.nuevas })
                        : undefined
                  }
                  end={end}
                  title={collapsed ? (enPreparacion ? t('{v1} (en preparación)', { v1: localize(label) }) : localize(label)) : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                      collapsed && 'justify-center px-0',
                      isActive && currentPage?.to === to
                        ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
                        : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={cn('size-[18px] shrink-0', isActive && currentPage?.to === to && 'text-link')} />
                      {!collapsed && <span className={to.startsWith('/creditos') ? 'min-w-0 whitespace-normal leading-snug' : 'truncate'}>{localize(label)}</span>}
                      {!collapsed && to === '/aprobaciones' && (
                        <Conteo numero={aprobaciones.data?.pendientesParaMi ?? 0} texto={t('{v1} pendientes para mí', { v1: aprobaciones.data?.pendientesParaMi ?? 0 })} />
                      )}
                      {!collapsed && to === '/auditoria/alertas' && alertasNuevas.data && (
                        <Conteo numero={alertasNuevas.data.nuevas} texto={t('{v1} nuevas', { v1: alertasNuevas.data.nuevas })} />
                      )}
                      {!collapsed && enPreparacion && (
                        <span className="ml-auto shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {t('Pronto')}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="print:hidden flex h-14 shrink-0 items-center gap-0 border-b border-border bg-card px-2 sm:gap-3 sm:px-6">
          {currentPage && (
            <p className="flex min-w-0 items-center gap-2 text-sm">
              {currentPage.sectionTitle && (
                <>
                  <span className="hidden font-semibold text-heading sm:inline">{localize(currentPage.sectionTitle)}</span>
                  <span className="hidden text-muted-foreground sm:inline">/</span>
                </>
              )}
              <span className="truncate text-muted-foreground">{localize(currentPage.label)}</span>
            </p>
          )}

          <div className="ml-auto flex items-center sm:gap-1 max-sm:[&_button]:ml-0 max-sm:[&_button]:size-8">
            <EstadoActualizacionAccesos />
            <NotificacionesAprobaciones />
            <HeaderUser />
            <div className="md:ml-3"><LanguageMenu compacto /></div>
            <UserMenu />
          </div>
        </header>

        <div className="print:hidden border-b border-border bg-card px-4 py-2 sm:px-6"><SelectorAgencia /></div>
        <AvisoCambioAgencia />
        <BajandoPantalla />
        {/* `relative`: lo absoluto sin ancestro posicionado (p. ej. `sr-only`) queda dentro del scroll y no alarga el documento */}
        <main ref={contenido} id="contenido" tabIndex={-1} lang={translatedPage ? undefined : 'es'} className="relative outline-none print:overflow-visible print:p-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <TranslationScope.Provider value={translatedPage ? null : 'es'}>
            {(state as { sinAcceso?: boolean } | null)?.sinAcceso && <Aviso tono="error" className="mb-4">No tienes acceso a esta sección.</Aviso>}
            <Outlet />
          </TranslationScope.Provider>
        </main>
      </div>
      <AvisoInactividad />
    </div>
  )
}

/** La pantalla pedida se está bajando y la anterior sigue a la vista: la línea sale sólo si tarda. */
function BajandoPantalla() {
  const t = useTranslate()
  const bajando = useNavigation().state === 'loading'
  return (
    <div aria-live="polite" className="relative z-10 h-0 print:hidden">
      {bajando && (
        <div className="absolute inset-x-0 top-0 h-0.5 animate-in fade-in-0 fill-mode-backwards delay-300">
          <div className="size-full animate-pulse bg-primary motion-reduce:animate-none" />
          <span className="sr-only">{t('Cargando información…')}</span>
        </div>
      )}
    </div>
  )
}

/** Insignia del menú: se ve el número y el lector de pantalla oye qué cuenta */
function Conteo({ numero, texto }: { numero: number; texto: string }) {
  return (
    <>
      <Badge variant="secondary" aria-hidden="true">{numero}</Badge>
      <span className="sr-only">{texto}</span>
    </>
  )
}

/** Agencia del usuario: «Agencia <nombre>» (o el id mientras el catálogo no responda) o «Sin agencia asignada» */
function useAgenciaLabel() {
  const t = useTranslate()
  const idAgencia = useAuthStore((state) => state.user?.idAgencia ?? null)
  const nombreAgencia = useAuthStore((state) => state.user?.nombreAgencia)
  const { data: agencias } = useAgencias()
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  if (contexto.data?.alcanceGlobal || (contexto.data?.accesoTodasAgencias && contexto.data.agenciasPermitidas.length > 1)) return t('Acceso a todas las agencias')
  if (!idAgencia) return t('Sin agencia asignada')
  const agencia = agencias?.find((item) => item.idAgencia === idAgencia)
  return t('Agencia {v1}', { v1: agencia?.nombre ?? nombreAgencia ?? idAgencia })
}

function UltimoIngreso() {
  const t = useTranslate()
  const language = useLanguage()
  const ultimaConexion = useAuthStore((state) => state.user?.ultimaConexion)
  if (!ultimaConexion) return null
  const fecha = new Intl.DateTimeFormat(LOCALES[language], {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil',
  }).format(new Date(ultimaConexion))
  return <span className="truncate text-xs text-muted-foreground">{t('Último ingreso')} · {fecha}</span>
}

/** Usuario, rol, agencia e institución en el encabezado (desde `md`; en móvil se ven en el menú de usuario) */
function HeaderUser() {
  const localize = useTranslateKnown()
  const { nombre } = useInstitucion()
  const user = useAuthStore((state) => state.user)
  const agencia = useAgenciaLabel()
  if (!user) return null

  return (
    <div className="ml-2 hidden max-w-72 min-w-0 flex-col items-end md:flex">
      <span className="max-w-full truncate text-sm font-semibold text-heading">{user.nombre || user.email}</span>
      <span className="max-w-full truncate text-xs text-muted-foreground">
        {formatRoles(user.roles).split(', ').map(localize).join(', ')} · {agencia} · {nombre}
      </span>
      <UltimoIngreso />
    </div>
  )
}

function UserMenu() {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const { nombre } = useInstitucion()
  const user = useAuthStore((state) => state.user)
  const agencia = useAgenciaLabel()
  const theme = useThemeStore((state) => state.theme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const [signingOut, setSigningOut] = useState(false)
  const displayName = user?.nombre || user?.email || ''
  const isDark = theme === 'dark'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('Menú de usuario')}
        className="ml-2 flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {displayName.slice(0, 1).toUpperCase() || '?'}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-xl p-1.5">
        <DropdownMenuLabel className="flex flex-col gap-0.5 px-2.5 py-2 font-normal">
          <span className="truncate text-sm font-semibold text-heading">{displayName}</span>
          <span className="truncate text-sm text-muted-foreground">{user?.email}</span>
          <span className="truncate text-xs text-muted-foreground">
            {agencia} · {nombre}
          </span>
          <UltimoIngreso />
          {user && user.roles.length > 0 ? (
            <span className="mt-1.5 flex flex-wrap gap-1">
              {user.roles.map((role) => (
                <Badge key={role} className="h-5 bg-info/30 px-2 text-xs text-foreground">
                  {localize(formatRol(role))}
                </Badge>
              ))}
            </span>
          ) : (
            <span className="mt-1.5 text-xs text-muted-foreground">{t('Sin rol asignado')}</span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            toggleTheme()
          }}
          className="h-9 gap-2.5 rounded-lg px-2.5"
        >
          {isDark ? <Moon className="size-4" /> : <Sun className="size-4" />}
          {t('Tema')}
          <span className="ml-auto text-xs text-muted-foreground">{isDark ? t('Oscuro') : t('Claro')}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={signingOut}
          onSelect={() => {
            setSigningOut(true)
            void signOut()
          }}
          className="h-9 gap-2.5 rounded-lg px-2.5"
        >
          <LogOut className="size-4" />
          {signingOut ? t('Cerrando sesión…') : t('Cerrar sesión')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
