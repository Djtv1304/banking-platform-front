import type { Language } from '@/shared/i18n/language-store'
import { hasAnyRole } from '@/features/auth'
import { ALERTAS_ROLES, type AlertaSeguridad, type EstadoAlerta, type EstadoReglaAlerta } from '@/features/auditoria/api/alertas.contract'
import type { TonoInsignia } from '@/shared/ui'

/** Solo ADMIN puede consultar y gestionar alertas de seguridad. */
export function puedeGestionarAlertas(roles: readonly string[]): boolean {
  return hasAnyRole(roles, ALERTAS_ROLES)
}

/** Solo las alertas en estado Nueva admiten revisión. */
export function puedeRevisarAlerta(roles: readonly string[], alerta: Pick<AlertaSeguridad, 'estado'>): boolean {
  return alerta.estado === 'Nueva' && puedeGestionarAlertas(roles)
}

/** Formatea una fecha UTC en zona horaria America/Guayaquil. */
export function formatearFechaGuayaquil(fechaUtc: string | null, idioma: Language = 'es'): string {
  return fechaUtc ? new Date(fechaUtc).toLocaleString(idioma === 'en' ? 'en-US' : 'es-EC', { timeZone: 'America/Guayaquil' }) : '—'
}

export function tonoEstadoAlerta(estado: EstadoAlerta): TonoInsignia {
  return estado === 'Nueva' ? 'advertencia' : 'exito'
}

export function textoEstadoRegla(estado: EstadoReglaAlerta) {
  return estado === 'A' ? 'Activa' : 'Inactiva'
}
