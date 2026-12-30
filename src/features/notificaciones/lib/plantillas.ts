import type { Message } from '@/shared/i18n/catalog'
import { toApiError } from '@/shared/api'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'
import type { TonoInsignia } from '@/shared/ui'
import type { Canal } from '@/features/notificaciones/api/notificaciones.contract'
import type {
  AccionSuscripcion,
  Combinacion,
  EdicionPreferencias,
  EstadoVersion,
  Medio,
  Otorgante,
  Plantilla,
  TipoCliente,
  TipoEnvio,
  Version,
} from '@/features/notificaciones/api/plantillas.contract'

export const NOMBRE_TIPO_CLIENTE: Record<TipoCliente, Message> = { TODOS: 'Todos los clientes', NATURAL: 'Persona natural', JURIDICO: 'Persona jurídica' }
export const NOMBRE_VERSION: Record<EstadoVersion, Message> = {
  Borrador: 'Borrador',
  EnAprobacion: 'Esperando aprobación',
  Aprobada: 'Aprobada',
  Descartada: 'Versión descartada',
}
export const TONO_VERSION: Record<EstadoVersion, TonoInsignia> = { Borrador: 'info', EnAprobacion: 'advertencia', Aprobada: 'neutro', Descartada: 'neutro' }

export const NOMBRE_TIPO: Record<TipoEnvio, Message> = { INFORMATIVO: 'Recordatorios e informativos', COMERCIAL: 'Promociones y campañas' }
export const NOMBRE_ACCION: Record<AccionSuscripcion, Message> = {
  ALTA: 'Registrar autorización',
  CONFIRMACION: 'Confirmar autorización',
  BAJA: 'Registrar baja',
  OPOSICION: 'Registrar oposición',
}
export const ACCION_HECHA: Record<AccionSuscripcion, Message> = {
  ALTA: 'Autorizó',
  CONFIRMACION: 'Confirmó la autorización',
  BAJA: 'Se dio de baja',
  OPOSICION: 'Se opuso',
}
export const NOMBRE_MEDIO: Record<Medio, Message> = { OFICINA: 'Oficina', TELEFONO: 'Teléfono', CORREO: 'Correo', APP: 'Aplicación', WHATSAPP: 'WhatsApp', SMS: 'SMS' }

export const NOMBRE_OTORGANTE: Record<Otorgante, Message> = { TITULAR: 'El propio cliente', REPRESENTANTE: 'Su tutor o representante legal' }

export const mismaCombinacion = (p: Plantilla, c: Combinacion) => p.evento === c.evento && p.canal === c.canal && p.tipoCliente === c.tipoCliente

/** La versión que se está preparando, si hay una. */
/** Sin repetir: la vigente viene siempre en la primera parte, aunque sea más antigua. */
export const unirVersiones = (recientes: Version[], anteriores: Version[]) =>
  [...new Map([...anteriores, ...recientes].map((v) => [v.idVersion, v])).values()].sort((a, b) => b.numero - a.numero)
export const versionAbierta = (versiones: Version[]) => versiones.find((v) => v.estado === 'Borrador' || v.estado === 'EnAprobacion')

/** Una autorización comercial necesita el respaldo y quién la dio; una baja nunca lo exige. */
export const exigeRespaldo = (tipo: TipoEnvio, accion: AccionSuscripcion) => tipo === 'COMERCIAL' && (accion === 'ALTA' || accion === 'CONFIRMACION')

export interface FormularioPreferencias { canales: Canal[]; horaDesde: string; horaHasta: string; montoMinimo: string }

/** El monto escrito en dólares; null si está vacío y undefined si no es válido. */
export function leerMonto(texto: string): number | null | undefined {
  if (!texto.trim()) return null
  const centavos = centavosDeTexto(texto)
  return centavos ? dolaresDeCentavos(centavos) : undefined
}

/** Otra persona guardó estas preferencias después de que se cargaron. */
export function cambiadasPorOtra(error: unknown): boolean {
  return toApiError(error).code === 'PREFERENCIAS_CAMBIADAS'
}

/** `version` es la que se leyó junto con el formulario, no la última recibida: así se nota un cambio ajeno. */
export function validarPreferencias(f: FormularioPreferencias, version?: string): { error: Message } | { datos: EdicionPreferencias } {
  if (!f.canales.length) return { error: 'Elige al menos un canal. Para no recibir nada, registra la baja.' }
  if (!f.horaDesde !== !f.horaHasta) return { error: 'Indica las dos horas o ninguna.' }
  if (f.horaDesde && f.horaDesde === f.horaHasta) return { error: 'Las horas no pueden ser iguales.' }
  const montoMinimo = leerMonto(f.montoMinimo)
  if (montoMinimo === undefined) return { error: 'Escribe un monto mayor que cero o deja el campo vacío.' }
  return { datos: { canales: f.canales, horaDesde: f.horaDesde || null, horaHasta: f.horaHasta || null, montoMinimo, ...(version ? { version } : {}) } }
}
