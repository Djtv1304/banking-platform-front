import type { AccionAlerta, CambioAlerta, CodigoRegla, DetalleAlertaGestion, EstadoAlertaGestion, Responsable, Unidad } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { ApiError, toApiError } from '@/shared/api'
import type { Message, MessageValues } from '@/shared/i18n/catalog'
import { formatCurrency } from '@/shared/i18n/formats'
import { LOCALES, type Language } from '@/shared/i18n/language-store'
import type { TonoInsignia } from '@/shared/ui'

type Traducir = (mensaje: Message, valores?: MessageValues) => string

export const NOMBRE_REGLA: Record<CodigoRegla, Message> = {
  SALDO_NEGATIVO: 'Cuenta con saldo negativo',
  SALDO_BOVEDA_BAJO: 'Bóveda bajo su límite mínimo',
  LIMITE_SUPERADO: 'Bóveda o caja sobre su límite máximo',
  EXCEPCION_VENCIDA: 'Diferencia de cajero vencida sin resolver',
  POLIZA_POR_CADUCAR: 'Póliza por caducar',
  CALENDARIO_POR_VENCER: 'Calendario contable por terminar',
}

const SIGNIFICADO_UMBRAL: Record<CodigoRegla, Message> = {
  SALDO_NEGATIVO: 'Avisa cuando el saldo de una cuenta es menor que este valor.',
  SALDO_BOVEDA_BAJO: '100 % = el límite mínimo de la bóveda. Avisa cuando el saldo baja de ese porcentaje.',
  LIMITE_SUPERADO: '100 % = el límite máximo de la bóveda o caja. Avisa cuando el saldo supera ese porcentaje.',
  EXCEPCION_VENCIDA: 'Días que pasan desde que vence la diferencia hasta que se avisa.',
  POLIZA_POR_CADUCAR: 'Días antes de que caduque la póliza en que se avisa.',
  CALENDARIO_POR_VENCER: 'Días antes de que termine el calendario en que se avisa.',
}

const conocida = (codigo: string): codigo is CodigoRegla => Object.hasOwn(NOMBRE_REGLA, codigo)

/** Una regla que la pantalla no conoce se muestra con el nombre que envía el servidor. */
export const nombreRegla = (codigo: string, delServidor: string, t: Traducir) => (conocida(codigo) ? t(NOMBRE_REGLA[codigo]) : delServidor)

export const significadoUmbral = (codigo: string, t: Traducir) => (conocida(codigo) ? t(SIGNIFICADO_UMBRAL[codigo]) : null)

export const NOMBRE_ESTADO: Record<EstadoAlertaGestion, Message> = { Pendiente: 'Pendiente', EnAtencion: 'En atención', Atendida: 'Atendida' }

export const TONO_ESTADO: Record<EstadoAlertaGestion, TonoInsignia> = { Pendiente: 'advertencia', EnAtencion: 'info', Atendida: 'exito' }

export const NOMBRE_TIPO: Record<Responsable['tipo'], Message> = { usuario: 'Persona', cargo: 'Cargo' }

export function valorConUnidad(valor: number, unidad: Unidad, idioma: Language, t: Traducir): string {
  if (unidad === 'USD') return formatCurrency(idioma, valor, 'USD')
  if (unidad === 'PORCENTAJE') {
    const numero = new Intl.NumberFormat(LOCALES[idioma], { maximumFractionDigits: 2 }).format(valor)
    return idioma === 'es' ? `${numero}\u00a0%` : `${numero}%`
  }
  return valor === 1 ? t('1 día') : t('{dias} días', { dias: new Intl.NumberFormat(LOCALES[idioma]).format(valor) })
}

export const fechaHora = (utc: string, idioma: Language) =>
  new Date(utc).toLocaleString(LOCALES[idioma], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' })

export function textoCambio({ accion, responsableAnterior, responsableNuevo }: CambioAlerta, t: Traducir): string {
  if (accion === 'Tomada') return t('Tomada')
  if (accion === 'Atendida') return t('Atendida')
  const sinNombre = t('Sin nombre disponible')
  return t('Reasignada de {anterior} a {nuevo}', { anterior: responsableAnterior ?? sinNombre, nuevo: responsableNuevo ?? sinNombre })
}

const MENSAJES: Record<string, Message> = {
  ALERTA_DESACTUALIZADA: 'La alerta cambió mientras la tenías abierta. Ya ves los datos actuales y lo que escribiste sigue aquí: revísalos y vuelve a intentarlo.',
  ALERTA_YA_EN_ATENCION: 'La alerta ya está en atención.',
  ALERTA_YA_ATENDIDA: 'La alerta ya fue atendida.',
  ALERTA_NO_ENCONTRADA: 'La alerta no existe o ya no está a tu cargo.',
  MISMO_RESPONSABLE: 'La alerta ya está a cargo de ese responsable.',
  NO_ES_RESPONSABLE: 'La alerta está a cargo de otra persona.',
  SIN_PERMISO: 'No tienes permiso para hacer este cambio.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
  USUARIO_NO_DISPONIBLE: 'Esa persona no está activa. Elige otra.',
  CARGO_SIN_OCUPANTE: 'El cargo no está vigente o nadie lo ocupa hoy. Elige otro.',
  REGLA_SIN_FUENTE: 'Todavía no hay pólizas registradas: esta regla no se puede activar.',
  SOLICITUD_YA_PENDIENTE: 'Esta regla ya tiene un cambio pendiente de aprobación. Consúltalo en Aprobaciones.',
  UMBRAL_FUERA_DE_RANGO: 'El umbral está fuera del rango permitido.',
  UMBRAL_NO_ENTERO: 'Los días del umbral van sin decimales.',
}

/** Si, al recargar tras el conflicto, el servidor ya no ofrece la acción, no se invita a repetirla. */
export function mensajeErrorCambio(error: unknown, accion: AccionAlerta['accion'] | undefined, acciones: DetalleAlertaGestion['acciones'], t: Traducir): string | undefined {
  if (accion && !acciones.includes(accion) && toApiError(error).code === 'ALERTA_DESACTUALIZADA') {
    return t('Ya no puedes hacer este cambio: la alerta fue atendida o cambió de responsable.')
  }
  return mensajeError(error, t)
}

/** Para `ErrorApi`, que añade el código de soporte. Sin texto propio, muestra el del servidor. */
export function mensajeError(error: unknown, t: Traducir): string | undefined {
  const { code } = toApiError(error)
  return Object.hasOwn(MENSAJES, code) ? t(MENSAJES[code]) : undefined
}

/** El mismo error, con el texto en el idioma elegido, para las piezas que no aceptan `mensaje`. Conserva el código de soporte. */
export function errorTraducido(error: unknown, t: Traducir): unknown {
  const mensaje = error ? mensajeError(error, t) : undefined
  if (!mensaje) return error
  const { status, code, fields, traceId } = toApiError(error)
  return new ApiError(mensaje, status, code, fields, traceId)
}
