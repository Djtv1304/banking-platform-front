import type { Message } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import type { TonoInsignia } from '@/shared/ui'
import type { Canal, ClienteEncontrado, Envio, EstadoEnvio, Intento } from '@/features/notificaciones/api/notificaciones.contract'

export const NOMBRE_CANAL: Record<Canal, Message> = { SMS: 'SMS', CORREO: 'Correo', WHATSAPP: 'WhatsApp', APP: 'Aplicación' }

export const NOMBRE_ESTADO: Record<EstadoEnvio, Message> = {
  Pendiente: 'Pendiente',
  EnCurso: 'En curso',
  Entregado: 'Entregado',
  Parcial: 'Parcial',
  Fallido: 'Fallido',
  Omitido: 'Omitido',
}

export const TONO_ESTADO: Record<EstadoEnvio, TonoInsignia> = {
  Pendiente: 'info',
  EnCurso: 'info',
  Entregado: 'exito',
  Parcial: 'advertencia',
  Fallido: 'peligro',
  Omitido: 'neutro',
}

export const NOMBRE_CATEGORIA: Record<Envio['categoria'], Message> = {
  SEGURIDAD: 'Seguridad',
  OPERACION: 'Operación',
  INFORMATIVO: 'Informativo',
  COBRANZA: 'Cobranza',
  COMERCIAL: 'Comercial',
}

const MOTIVOS: Record<string, Message> = {
  // Del envío
  SIN_CONTACTO: 'El destinatario no tiene un contacto utilizable.',
  SIN_CANAL_ALTERNO: 'Salió por una sola vía: no hay otro canal disponible.',
  CANALES_AGOTADOS: 'Ningún canal respondió tras todos los reintentos.',
  FUERA_DE_HORARIO: 'Cobranza fuera de horario: espera al próximo día hábil, de 07:00 a 20:00.',
  LIMITE_DIARIO_COBRANZA: 'Ya se le cobró hoy por todos los canales: espera al próximo día hábil.',
  SIN_AUTORIZACION: 'Aviso comercial sin autorización registrada del cliente.',
  SIN_CONFIRMACION: 'El cliente autorizó las promociones, pero falta que lo confirme.',
  BAJA_DEL_CLIENTE: 'El cliente pidió no recibir estos avisos.',
  CANALES_DESACTIVADOS: 'El cliente no acepta estos avisos por los canales disponibles.',
  MONTO_MENOR_AL_MINIMO: 'El monto es menor que el mínimo que eligió el cliente.',
  FUERA_DE_HORARIO_COMERCIAL: 'Las promociones salen de lunes a viernes, de 08:00 a 20:00 o en las horas que pidió el cliente.',
  FUERA_DE_HORARIO_PREFERIDO: 'Fuera del horario que eligió el cliente: espera a que empiece.',
  SIN_PLANTILLA_APROBADA: 'Las promociones solo salen con una plantilla aprobada.',
  // Por qué salió con el texto del sistema
  SIN_PLANTILLA: 'No hay una plantilla para este aviso.',
  PLANTILLA_SIN_APROBAR: 'Hay una plantilla, pero ninguna versión aprobada y vigente.',
  DATOS_INCOMPLETOS: 'Al aviso le faltaban datos que la plantilla usa.',
  SMS_DEMASIADO_LARGO: 'Con los datos del cliente, el mensaje de la plantilla no cabía en un SMS.',
  PLANTILLA_DE_OTRA_CATEGORIA: 'La plantilla es de otro tipo de aviso.',
  // Del intento
  ADJUNTO_NO_DISPONIBLE: 'No se pudo leer el archivo adjunto.',
  CANAL_NO_DISPONIBLE: 'El canal no respondió.',
  ERROR_CONECTOR: 'El proveedor del canal devolvió un error.',
  SIN_PROVEEDOR: 'El canal no tiene un proveedor configurado.',
  INTERRUMPIDO: 'El intento se interrumpió; no se sabe si llegó.',
}

/** El texto del motivo; un código que la pantalla no conoce se muestra tal como llega. */
export function textoMotivo(codigo: string | null, t: (m: Message) => string): string {
  if (!codigo) return '—'
  return Object.hasOwn(MOTIVOS, codigo) ? t(MOTIVOS[codigo]) : codigo
}

export const TONO_INTENTO: Record<Intento['resultado'], TonoInsignia> = { EnCurso: 'info', Entregado: 'exito', Fallido: 'peligro' }

export function fechaHora(utc: string | null, idioma: Language): string {
  if (!utc) return '—'
  return new Date(utc).toLocaleString(idioma === 'en' ? 'en-US' : 'es-EC', { timeZone: 'America/Guayaquil' })
}

/** YYYY-MM-DD de Ecuador, desplazado `dias`. */
export function diaEcuador(dias = 0, ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date(ahora.getTime() + dias * 86_400_000))
}

export function nombreCliente(c: ClienteEncontrado): string {
  return c.razonSocial?.trim() || [c.nombres, c.apellidos].filter(Boolean).join(' ').trim() || `#${c.idCliente}`
}
