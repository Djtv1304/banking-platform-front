import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Landmark, LogOut, Moon, Settings2, Sun } from 'lucide-react'
import { Link, useLocation, useNavigation } from 'react-router'

import { obtenerContextoAgencias, formatRol, formatRoles, signOut, useAuthStore } from '@/features/auth'
import { RUTA_CONSOLA, esRutaConsola } from '@/app/router/espacios'
import { useAgencias } from '@/features/catalogos'
import { useThemeStore } from '@/shared/theme'
import { useInstitucion } from '@/shared/institucion'
import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'

// Piezas del encabezado que comparten el core y la consola de administración.

/** La pantalla pedida se está bajando y la anterior sigue a la vista: la línea sale sólo si tarda. */
export function BajandoPantalla() {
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
export function HeaderUser() {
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

export function UserMenu() {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const { nombre } = useInstitucion()
  const user = useAuthStore((state) => state.user)
  const agencia = useAgenciaLabel()
  const theme = useThemeStore((state) => state.theme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const [signingOut, setSigningOut] = useState(false)
  const displayName = user?.nombre || user?.email || ''
  const enConsola = esRutaConsola(useLocation().pathname)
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
        {user?.administradorPlataforma && (
          <DropdownMenuItem asChild className="h-9 gap-2.5 rounded-lg px-2.5">
            <Link to={enConsola ? '/' : RUTA_CONSOLA}>
              {enConsola ? <Landmark className="size-4" /> : <Settings2 className="size-4" />}
              {enConsola ? t('Core bancario') : t('Administración SaaS')}
            </Link>
          </DropdownMenuItem>
        )}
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
