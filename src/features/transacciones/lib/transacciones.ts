import { translate, isMessage, type Message } from '@/shared/i18n/catalog'
import { LOCALES, type Language } from '@/shared/i18n/language-store'
import { TIPOS_TRANSACCION, etiquetaTipo as nombreTipo } from '@/shared/lib/tipos-transaccion'
import type { TonoInsignia } from '@/shared/ui'
import { ApiError, toApiError } from '@/shared/api'
import type { CampoOrden, ItemTransaccion } from '@/features/transacciones/api/transacciones.contract'

/* Reglas de la consulta de transacciones (E7-12), sin UI para probarlas aparte */

export const PAGE_SIZE = 20

export interface FiltrosTransacciones {
  desde: string
  hasta: string
  /** Vacío: el backend usa la agencia de la sesión, o todas si es ADMIN */
  idAgencia: string
  tipoTransaccion: string
  estado: string
  idCanal: string
}

export interface OrdenTransacciones {
  campo: CampoOrden
  direccion: 'asc' | 'desc'
}

export const ORDEN_INICIAL: OrdenTransacciones = { campo: 'fechaHoraSistema', direccion: 'desc' }

/** El día del calendario local en `YYYY-MM-DD` (`toISOString` usa UTC y de noche ya sería mañana) */
export const diaLocal = (fecha: Date) =>
  [fecha.getFullYear(), fecha.getMonth() + 1, fecha.getDate()].map((n, i) => String(n).padStart(i === 0 ? 4 : 2, '0')).join('-')

/** Abre con las transacciones de hoy, de cualquier tipo, estado y canal */
export const filtrosIniciales = (hoy = new Date()): FiltrosTransacciones => ({
  desde: diaLocal(hoy),
  hasta: diaLocal(hoy),
  idAgencia: '',
  tipoTransaccion: '',
  estado: '',
  idCanal: '',
})

const esDia = (valor: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const [anio, mes, dia] = valor.split('-').map(Number)
  return diaLocal(new Date(anio, mes - 1, dia)) === valor
}

/** El backend exige las dos fechas y rechaza `desde > hasta`; aquí se evita la llamada */
export function erroresFiltros({ desde, hasta }: Pick<FiltrosTransacciones, 'desde' | 'hasta'>, idioma: Language = 'es') {
  const errores: Partial<Record<'desde' | 'hasta', string>> = {}
  if (!esDia(desde)) errores.desde = translate(idioma, 'Ingresa la fecha desde la que quieres consultar.')
  if (!esDia(hasta)) errores.hasta = translate(idioma, 'Ingresa la fecha hasta la que quieres consultar.')
  // `YYYY-MM-DD` se ordena igual como texto que como fecha
  else if (!errores.desde && desde > hasta) errores.hasta = translate(idioma, 'La fecha «Hasta» no puede ser anterior a «Desde».')
  return errores
}

/** Parámetros de TRX-01: los filtros vacíos no se envían */
export function armarParametros(filtros: FiltrosTransacciones, page: number, orden: OrdenTransacciones) {
  const params: Record<string, string> = {
    desde: filtros.desde,
    hasta: filtros.hasta,
    page: String(page),
    pageSize: String(PAGE_SIZE),
    sort: `${orden.campo},${orden.direccion}`,
  }
  for (const campo of ['idAgencia', 'tipoTransaccion', 'estado', 'idCanal'] as const) {
    if (filtros[campo]) params[campo] = filtros[campo]
  }
  return params
}

/** Un clic en la misma columna invierte el orden; en otra, empieza de mayor a menor */
export const alternarOrden = (actual: OrdenTransacciones, campo: CampoOrden): OrdenTransacciones =>
  actual.campo === campo ? { campo, direccion: actual.direccion === 'desc' ? 'asc' : 'desc' } : { campo, direccion: 'desc' }

export function etiquetaTipo(tipo: string | null | undefined, idioma: Language = 'es') {
  if (!tipo) return '—'
  if (!TIPOS_TRANSACCION.some((codigo) => codigo === tipo)) return tipo
  const nombre = nombreTipo(tipo)
  return isMessage(nombre) ? translate(idioma, nombre) : nombre
}

const etiquetas: Record<string, Message> = {
  Completada: 'Completada', Rechazada: 'Rechazada', Reversada: 'Reversada',
  Normal: 'Normal', Reverso: 'Reverso', Titular: 'Titular', Autorizado: 'Autorizado', Tercero: 'Tercero',
  Origen: 'Origen', Destino: 'Destino', Pendiente: 'Pendiente', Aprobada: 'Aprobada', Cancelada: 'Cancelada',
}

export function etiquetaCodigo(valor: string | null | undefined, idioma: Language) {
  if (!valor) return '—'
  return Object.hasOwn(etiquetas, valor) ? translate(idioma, etiquetas[valor]) : valor
}

const TONOS: Record<string, TonoInsignia> = { Completada: 'exito', Rechazada: 'peligro', Reversada: 'advertencia' }

export const tonoEstado = (estado: string | null | undefined): TonoInsignia => (estado ? TONOS[estado] ?? 'neutro' : 'neutro')

const DINERO = (idioma: Language) => new Intl.NumberFormat(LOCALES[idioma], { style: 'currency', currency: 'USD' })
const FECHA_HORA = (idioma: Language) => new Intl.DateTimeFormat(LOCALES[idioma], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' })

export const formatearDinero = (monto: number | null | undefined, idioma: Language = 'es') => (monto == null ? '—' : DINERO(idioma).format(monto))

export function formatearFechaHora(iso: string | null | undefined, idioma: Language = 'es') {
  if (!iso) return '—'
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? iso : FECHA_HORA(idioma).format(fecha)
}

/** Lo que muestra cada fila, sea transacción o rechazo de una cuenta que no existía */
export interface FilaTransaccion {
  clave: string
  /** Solo las transacciones tienen detalle (TRX-02) */
  idTransaccion: number | null
  fechaHora: string
  comprobante: string
  tipo: string
  /** Tipo propio de la cooperativa (PAR-I04) */
  nombreTipoPropio: string | null
  idCuenta: number | null
  /** Número que se pidió en un rechazo sin cuenta */
  cuentaSolicitada: number | null
  idAgencia: string
  idCanal: number | null
  monto: number | null
  estado: string
}

export function filaTransaccion(item: ItemTransaccion): FilaTransaccion {
  if ('idRechazoSinCuenta' in item) {
    return {
      clave: `rechazo-${item.idRechazoSinCuenta}`,
      idTransaccion: null,
      fechaHora: item.fechaHoraSistema,
      comprobante: '—',
      tipo: item.tipoTransaccion,
      nombreTipoPropio: null,
      idCuenta: null,
      cuentaSolicitada: item.cuentaSolicitada,
      idAgencia: item.idAgencia,
      idCanal: item.idCanal ?? null,
      monto: item.monto,
      estado: item.estado,
    }
  }
  return {
    clave: `trx-${item.idTransaccion}`,
    idTransaccion: item.idTransaccion,
    fechaHora: item.fechaHoraSistema ?? '',
    comprobante: item.numeroComprobante ?? '—',
    tipo: item.tipoTransaccion ?? '',
    nombreTipoPropio: item.nombreTipoPropio ?? null,
    idCuenta: item.idCuenta ?? null,
    cuentaSolicitada: null,
    idAgencia: item.idAgencia ?? '',
    idCanal: item.idCanal ?? null,
    monto: item.monto ?? null,
    estado: item.estado ?? '',
  }
}

export const resumenPaginacion = (page: number, total: number, idioma: Language = 'es') => {
  if (total === 0) return translate(idioma, 'Sin resultados')
  const desde = (page - 1) * PAGE_SIZE + 1
  return translate(idioma, '{desde}–{hasta} de {total}', { desde, hasta: Math.min(page * PAGE_SIZE, total), total })
}

export const totalPaginas = (total: number) => Math.max(1, Math.ceil(total / PAGE_SIZE))

const MENSAJES: Record<string, Message> = {
  RANGO_FECHAS_INVALIDO: 'La fecha «Desde» debe ser anterior o igual a «Hasta».',
  SIN_ACCESO_AGENCIA: 'Solo puedes consultar las transacciones de tu agencia.',
  TRANSACCION_NO_ENCONTRADA: 'No encontramos esa transacción en tu agencia.',
  TRANSACCION_YA_REVERSADA: 'Esta transacción ya fue reversada.',
  CANAL_NO_DISPONIBLE: 'El canal para reversar pagos de crédito no está configurado. Avisa al administrador.',
  TRANSACCION_NO_REVERSABLE: 'Esta transacción no se puede reversar.',
  REVERSO_NO_SOPORTADO: 'Este tipo de operación no admite reverso.',
  AUTORREVERSO_NO_PERMITIDO: 'No puedes reversar una operación que registraste tú.',
  JORNADA_CERRADA: 'La jornada de caja de esta operación ya se cerró. Ya no se puede reversar.',
  JORNADA_EN_CUADRE: 'La jornada de caja de esta operación ya está en cuadre. Ya no se puede reversar.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para reversar transacciones.',
  FUNCION_NO_DISPONIBLE: 'El reverso todavía no está habilitado.',
}

/** La tabla muestra ErrorApi. Conserva los detalles de soporte y los mensajes externos sin código propio. */
export function errorConsulta(error: unknown, idioma: Language) {
  if (error == null) return error
  const api = toApiError(error)
  if (!Object.hasOwn(MENSAJES, api.code)) return error
  return new ApiError(mensajeError(api, 'consultar', idioma), api.status, api.code, api.fields, api.traceId, api.bloqueos, api.montoRequerido)
}

export function mensajeError(error: unknown, accion: 'consultar' | 'reversar' = 'consultar', idioma: Language = 'es') {
  const apiError = toApiError(error)
  if (Object.hasOwn(MENSAJES, apiError.code)) return translate(idioma, MENSAJES[apiError.code])
  if (apiError.status === 403) {
    return translate(idioma, accion === 'consultar' ? 'Tu rol no tiene permiso para consultar transacciones.' : 'Tu rol no tiene permiso para reversar transacciones.')
  }
  return apiError.message
}

/** Solo una operación normal y completada admite reverso; el backend decide lo demás (jornada, saldo, piezas) */
export const admiteReverso = (trx: { estado?: string | null; tipoOperacion?: string | null; reverso?: object | null }) =>
  trx.estado === 'Completada' && trx.tipoOperacion === 'Normal' && trx.reverso == null

// E7-12 · Detalle ampliado

const FECHA = (idioma: Language) => new Intl.DateTimeFormat(LOCALES[idioma], { dateStyle: 'medium', timeZone: 'UTC' })

/** Fecha sin hora (YYYY-MM-DD) del asiento: se lee en UTC para que no se corra un día */
export function formatearFecha(iso: string | null | undefined, idioma: Language = 'es') {
  const fecha = iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null
  return fecha && !Number.isNaN(fecha.getTime()) ? FECHA(idioma).format(fecha) : '—'
}

function etiquetaCerrada(mapa: Record<string, Message>, codigo: string, idioma: Language) {
  const clave = codigo.trim().toUpperCase()
  return Object.hasOwn(mapa, clave) ? translate(idioma, mapa[clave]) : codigo || '—'
}

const MOVIMIENTOS_CUENTA: Record<string, Message> = { D: 'Débito', C: 'Crédito' }
export const etiquetaMovimientoCuenta = (tipo: string, idioma: Language = 'es') => etiquetaCerrada(MOVIMIENTOS_CUENTA, tipo, idioma)

const NATURALEZAS: Record<string, Message> = { I: 'Ingreso', E: 'Egreso' }
export const etiquetaNaturaleza = (naturaleza: string, idioma: Language = 'es') => etiquetaCerrada(NATURALEZAS, naturaleza, idioma)

const MOVIMIENTOS_CAJA: Record<string, Message> = {
  DEPOSITO: 'Depósito',
  RETIRO: 'Retiro',
  PAGO: 'Pago en efectivo',
  REVERSO_DEPOSITO: 'Reverso de depósito',
  REVERSO_RETIRO: 'Reverso de retiro',
}
export const etiquetaMovimientoCaja = (codigo: string, idioma: Language = 'es') => etiquetaCerrada(MOVIMIENTOS_CAJA, codigo, idioma)

const TRATAMIENTOS: Record<string, Message> = { GRAVADA: 'IVA', EXENTA: 'Exenta', NO_SUJETA: 'No sujeta' }

/** «IVA 15 %: $0,15» para la gravada; la exenta y la no sujeta no tienen valor de impuesto que mostrar */
export function describirImpuesto(impuesto: { tratamiento: string; porcentaje?: number | null; monto: number } | null | undefined, idioma: Language = 'es') {
  if (!impuesto) return '—'
  const tratamiento = impuesto.tratamiento.trim().toUpperCase()
  const nombre = etiquetaCerrada(TRATAMIENTOS, impuesto.tratamiento, idioma)
  if (tratamiento !== 'GRAVADA') return nombre
  const porcentaje = impuesto.porcentaje == null ? '' : ` ${impuesto.porcentaje.toLocaleString(LOCALES[idioma])} %`
  return `${nombre}${porcentaje}: ${formatearDinero(impuesto.monto, idioma)}`
}

/** El back marca como reimpresión toda impresión después de la primera */
export function resumenImpresiones(impresiones: { total: number; reimpresiones: number } | null | undefined, idioma: Language = 'es') {
  if (!impresiones) return null
  if (impresiones.total === 0) return translate(idioma, 'Sin imprimir')
  const veces = impresiones.total === 1 ? translate(idioma, '1 vez') : translate(idioma, '{n} veces', { n: impresiones.total })
  if (impresiones.reimpresiones === 0) return translate(idioma, 'Impreso {veces}', { veces })
  const reimpresiones = impresiones.reimpresiones === 1
    ? translate(idioma, '1 reimpresión')
    : translate(idioma, '{n} reimpresiones', { n: impresiones.reimpresiones })
  return translate(idioma, 'Impreso {veces} ({reimpresiones})', { veces, reimpresiones })
}

const DOCUMENTOS: Record<string, Message> = { CED: 'Cédula', RUC: 'RUC', PAS: 'Pasaporte' }

/** «Cédula ****5675»: el número ya llega enmascarado desde el back */
export function documentoPersona(persona: { tipoDocumento?: string | null; documentoEnmascarado?: string | null }, idioma: Language = 'es') {
  const tipo = persona.tipoDocumento?.trim()
  return [tipo ? etiquetaCerrada(DOCUMENTOS, tipo, idioma) : null, persona.documentoEnmascarado].filter(Boolean).join(' ') || '—'
}
