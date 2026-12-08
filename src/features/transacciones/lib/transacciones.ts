import type { TonoInsignia } from '@/shared/ui'
import { toApiError } from '@/shared/api'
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
export function erroresFiltros({ desde, hasta }: Pick<FiltrosTransacciones, 'desde' | 'hasta'>) {
  const errores: Partial<Record<'desde' | 'hasta', string>> = {}
  if (!esDia(desde)) errores.desde = 'Ingresa la fecha desde la que quieres consultar.'
  if (!esDia(hasta)) errores.hasta = 'Ingresa la fecha hasta la que quieres consultar.'
  // `YYYY-MM-DD` se ordena igual como texto que como fecha
  else if (!errores.desde && desde > hasta) errores.hasta = 'La fecha «Hasta» no puede ser anterior a «Desde».'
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

const TIPOS: Record<string, string> = {
  Deposito: 'Depósito',
  Transferencia_Enviada: 'Transferencia enviada',
  Transferencia_Recibida: 'Transferencia recibida',
  Pago_Credito: 'Pago de crédito',
  Pago_Tarjeta: 'Pago de tarjeta',
  Comision: 'Comisión',
}

export const etiquetaTipo = (tipo: string | null | undefined) => (tipo ? TIPOS[tipo] ?? tipo.replaceAll('_', ' ') : '—')

const TONOS: Record<string, TonoInsignia> = { Completada: 'exito', Rechazada: 'peligro', Reversada: 'advertencia' }

export const tonoEstado = (estado: string | null | undefined): TonoInsignia => (estado ? TONOS[estado] ?? 'neutro' : 'neutro')

const DINERO = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const FECHA_HORA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' })

export const formatearDinero = (monto: number | null | undefined) => (monto == null ? '—' : DINERO.format(monto))

export function formatearFechaHora(iso: string | null | undefined) {
  if (!iso) return '—'
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? iso : FECHA_HORA.format(fecha)
}

/** Lo que muestra cada fila, sea transacción o rechazo de una cuenta que no existía */
export interface FilaTransaccion {
  clave: string
  /** Solo las transacciones tienen detalle (TRX-02) */
  idTransaccion: number | null
  fechaHora: string
  comprobante: string
  tipo: string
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
    idCuenta: item.idCuenta ?? null,
    cuentaSolicitada: null,
    idAgencia: item.idAgencia ?? '',
    idCanal: item.idCanal ?? null,
    monto: item.monto ?? null,
    estado: item.estado ?? '',
  }
}

export const resumenPaginacion = (page: number, total: number) => {
  if (total === 0) return 'Sin resultados'
  const desde = (page - 1) * PAGE_SIZE + 1
  return `${desde}–${Math.min(page * PAGE_SIZE, total)} de ${total}`
}

export const totalPaginas = (total: number) => Math.max(1, Math.ceil(total / PAGE_SIZE))

const MENSAJES: Record<string, string> = {
  RANGO_FECHAS_INVALIDO: 'La fecha «Desde» debe ser anterior o igual a «Hasta».',
  SIN_ACCESO_AGENCIA: 'Solo puedes consultar las transacciones de tu agencia.',
  TRANSACCION_NO_ENCONTRADA: 'No encontramos esa transacción en tu agencia.',
  TRANSACCION_YA_REVERSADA: 'Esta transacción ya fue reversada.',
  TRANSACCION_NO_REVERSABLE: 'Esta transacción no se puede reversar.',
  REVERSO_NO_SOPORTADO: 'Este tipo de operación no admite reverso.',
  AUTORREVERSO_NO_PERMITIDO: 'No puedes reversar una operación que registraste tú.',
  JORNADA_CERRADA: 'La jornada de caja de esta operación ya se cerró. Ya no se puede reversar.',
  JORNADA_EN_CUADRE: 'La jornada de caja de esta operación ya está en cuadre. Ya no se puede reversar.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para reversar transacciones.',
  FUNCION_NO_DISPONIBLE: 'El reverso todavía no está habilitado.',
  YA_REVERSADA: 'Esta transacción ya fue reversada.',
  SOLICITUD_YA_PENDIENTE: 'Esta transacción ya tiene un reverso pendiente de aprobación.',
  SALDO_INSUFICIENTE_REVERSO: 'La cuenta ya no tiene saldo suficiente para reversar esta operación.',
  JORNADA_REQUERIDA: 'Necesitas una jornada de caja abierta, con dotación y sin cuadre, para reversar esta operación.',
  DESGLOSE_REVERSO_INVALIDO: 'Una operación en efectivo se reversa desde la ventanilla, indicando los billetes y monedas.',
  JORNADA_SIN_INVENTARIO: 'Tu jornada de caja no lleva el control de billetes y monedas que exige este reverso.',
  INVENTARIO_DENOMINACIONES_PENDIENTE: 'El reverso todavía no está habilitado.',
}

export function mensajeError(error: unknown, accion: 'consultar' | 'reversar' = 'consultar') {
  const apiError = toApiError(error)
  if (MENSAJES[apiError.code]) return MENSAJES[apiError.code]
  if (apiError.status === 403) return `Tu rol no tiene permiso para ${accion} transacciones.`
  return apiError.message
}

/** Solo una operación normal y completada admite reverso; el backend decide lo demás (jornada, autor, tipo) */
export const admiteReverso = (trx: { estado?: string | null; tipoOperacion?: string | null }) =>
  trx.estado === 'Completada' && trx.tipoOperacion === 'Normal'
