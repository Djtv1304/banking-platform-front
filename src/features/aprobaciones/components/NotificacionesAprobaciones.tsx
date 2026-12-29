import { useState } from 'react'
import { Bell } from 'lucide-react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useActividadReciente, useAuthStore } from '@/features/auth'
import { obtenerNotificaciones } from '@/features/aprobaciones/api/aprobaciones.api'
import { useAccesosAprobaciones, useClaveAprobaciones } from '@/features/aprobaciones/hooks/useAprobaciones'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/shared/ui'
import { DropdownMenuTrigger } from '@/shared/ui/dropdown-menu'
import type { Solicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'

import { etiquetaObjetivo, idLegible } from '@/features/aprobaciones/lib/presentacion'

function clave(s: Solicitud) { return `${s.idSolicitud}:${s.estado}` }
function leerLeidas(usuario: string): string[] {
  try { const valor: unknown = JSON.parse(localStorage.getItem(`aprobaciones-leidas:${usuario}`) ?? '[]'); return Array.isArray(valor) ? valor.filter((v): v is string => typeof v === 'string').slice(-500) : [] } catch { return [] }
}
const ESTADOS = { Aprobada: 'fue aprobada y está pendiente de aplicación', Ejecutada: 'fue aprobada y aplicada', Rechazada: 'fue rechazada', Cancelada: 'fue cancelada', Fallida: 'no pudo aplicarse' } as const satisfies Record<Exclude<Solicitud['estado'], 'Pendiente'>, string>
export function NotificacionesAprobaciones() {
  const usuario = useAuthStore(s => s.user?.idUsuario ?? '')
  return <AvisosDeUsuario key={usuario} usuario={usuario} />
}
function AvisosDeUsuario({ usuario }: { usuario: string }) {
  const t = useTranslate()
  const language = useLanguage()
  const accesos = useAccesosAprobaciones(), key = useClaveAprobaciones()
  // Sin actividad reciente no se consulta: cada consulta renovaría la sesión (DSO-001)
  const activo = useActividadReciente()
  const [leidas, setLeidas] = useState(() => leerLeidas(usuario))
  const consulta = useQuery({ queryKey: [...key, 'notificaciones'], queryFn: obtenerNotificaciones, enabled: Boolean(usuario) && accesos.data?.puedeVer === true, retry: false, staleTime: 15_000, refetchInterval: activo ? 30_000 : false, refetchIntervalInBackground: false })
  const items = consulta.data?.items ?? [], nuevas = items.filter(s => !leidas.includes(clave(s))).length
  const marcar = (solicitudes: Solicitud[]) => {
    const siguientes = [...new Set([...leidas, ...solicitudes.map(clave)])].slice(-500)
    setLeidas(siguientes)
    try { localStorage.setItem(`aprobaciones-leidas:${usuario}`, JSON.stringify(siguientes)) } catch { /* La lectura sigue disponible sin almacenamiento local. */ }
  }
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={nuevas ? t('Notificaciones: {v1} sin leer', { v1: nuevas }) : t('Notificaciones')} title={t('Notificaciones')} className="relative size-9 rounded-lg text-muted-foreground"><Bell className="size-[18px]" />{nuevas > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">{nuevas > 99 ? '99+' : nuevas}</span>}</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-[min(24rem,calc(100vw-2rem))] p-2"><DropdownMenuLabel>{t('Solicitudes y resoluciones')}</DropdownMenuLabel><DropdownMenuSeparator />
    {consulta.isError || accesos.isError ? <p role="alert" className="p-3 text-sm">{t('No se pudieron consultar las notificaciones.')}</p> : consulta.isPending && accesos.data?.puedeVer ? <p className="p-3 text-sm">{t('Consultando notificaciones...')}</p> : !items.length ? <p className="p-3 text-sm text-muted-foreground">{t('No tienes notificaciones de aprobaciones.')}</p> : <div className="max-h-80 overflow-y-auto">{items.map(s => <DropdownMenuItem key={clave(s)} asChild className="items-start whitespace-normal py-3"><Link to={`/aprobaciones/${s.idSolicitud}`} onClick={() => marcar([s])}><span className="flex flex-col gap-1"><span className={leidas.includes(clave(s)) ? 'text-muted-foreground' : 'font-semibold'}>{s.estado === 'Pendiente' ? t('Solicitud #{v1} pendiente de tu revisión', { v1: s.idSolicitud }) : t('Tu solicitud #{v1} {v2}', { v1: s.idSolicitud, v2: t(ESTADOS[s.estado]) })}</span><span className="text-xs text-muted-foreground">{etiquetaObjetivo(s.tipoObjetivo, t)} {idLegible(s.tipoObjetivo, s.idObjetivo, t, s.persona)} · {new Date(s.fechaResolucion ?? s.fechaSolicitud).toLocaleString(LOCALES[language], { timeZone: 'America/Guayaquil' })}</span></span></Link></DropdownMenuItem>)}</div>}
    {items.length > 0 && <><DropdownMenuSeparator /><Button variant="ghost" className="w-full text-sm" onClick={() => marcar(items)}>{t('Marcar como leídas')}</Button></>}<DropdownMenuSeparator /><DropdownMenuItem asChild><Link to="/aprobaciones">{t('Ver todas las solicitudes')}</Link></DropdownMenuItem>
    {(consulta.data?.total ?? 0) > items.length && <p className="px-2 py-1 text-xs text-muted-foreground">{t('Se muestran las 50 notificaciones más recientes.')}</p>}
  </DropdownMenuContent></DropdownMenu>
}
