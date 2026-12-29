import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SlidersHorizontal } from 'lucide-react'
import { Link } from 'react-router'

import { PendientesInicio } from '@/features/aprobaciones'
import { AvisosEncargo } from '@/features/organizacion'
import { formatRol, obtenerAtajos, useAuthStore, useEncargosVigentes, usePermisos } from '@/features/auth'
import { PersonalizarAtajosDialog } from '@/features/dashboard/components/PersonalizarAtajosDialog'
import { filtrarAtajosDisponibles, resolverAtajosVisibles } from '@/features/dashboard/lib/atajos'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { Badge, Button } from '@/shared/ui'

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
  const [personalizando, setPersonalizando] = useState(false)
  const { acciones: delegadas } = useEncargosVigentes()

  const atajosQuery = useQuery({
    queryKey: ['auth', 'atajos', user?.idUsuario],
    queryFn: ({ signal }) => obtenerAtajos(signal),
    enabled: Boolean(user),
    retry: false,
  })

  if (!user) return null

  const firstName = user.nombre.split(' ')[0] || user.email
  const accionesDisponibles = filtrarAtajosDisponibles(user, permisos, delegadas)
  const acciones = resolverAtajosVisibles(accionesDisponibles, atajosQuery.data)
  const clavesIniciales = (atajosQuery.data?.length ? atajosQuery.data : acciones.map((accion) => accion.clave))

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

      <AvisosEncargo />

      {accionesDisponibles.length > 0 && (
        <section aria-labelledby="accesos-rapidos" className={cn(cardClassName, 'p-6')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="accesos-rapidos" className="font-semibold text-heading">{t('Accesos rápidos')}</h2>
            <Button type="button" variant="outline" size="sm" onClick={() => setPersonalizando(true)}>
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {t('Personalizar accesos')}
            </Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {acciones.map(({ clave, label, Icon, to }) => (
              <Link key={clave} to={to} className={actionClassName}>
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-link">
                  <Icon className="size-[18px]" />
                </span>
                {t(label)}
              </Link>
            ))}
          </div>
        </section>
      )}

      {personalizando && (
        <PersonalizarAtajosDialog
          idUsuario={user.idUsuario}
          disponibles={accionesDisponibles}
          clavesIniciales={clavesIniciales}
          alCerrar={() => setPersonalizando(false)}
        />
      )}

      <PendientesInicio />
    </div>
  )
}
