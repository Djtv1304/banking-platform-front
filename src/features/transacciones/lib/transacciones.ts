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
  Desembolso_Credito: 'Desembolso de crédito',
  Pago_Credito: 'Pago de crédito',
  Pago_Tarjeta: 'Pago de tarjeta',
  Aporte_Certificado: 'Aporte a certificados',
  Redencion_Certificado: 'Pago de redención de certificados',
  Pago_Interes: 'Pago de intereses',
  Cobro_Comision: 'Cobro de comisión',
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

// E7-12 · Detalle ampliado

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' })

/** Fecha sin hora (YYYY-MM-DD) del asiento: se lee en UTC para que no se corra un día */
export function formatearFecha(iso: string | null | undefined) {
  const fecha = iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null
  return fecha && !Number.isNaN(fecha.getTime()) ? FECHA.format(fecha) : '—'
}

/** «REVERSO_DEPOSITO» → «Reverso deposito»; un valor nuevo se muestra legible igual */
const legible = (valor: string) => {
  const texto = valor.trim().replaceAll('_', ' ').toLowerCase()
  return texto ? texto[0].toUpperCase() + texto.slice(1) : '—'
}

const MOVIMIENTOS_CUENTA: Record<string, string> = { D: 'Débito', C: 'Crédito' }
export const etiquetaMovimientoCuenta = (tipo: string) => MOVIMIENTOS_CUENTA[tipo.trim().toUpperCase()] ?? legible(tipo)

const NATURALEZAS: Record<string, string> = { I: 'Ingreso', E: 'Egreso' }
export const etiquetaNaturaleza = (naturaleza: string) => NATURALEZAS[naturaleza.trim().toUpperCase()] ?? legible(naturaleza)

const MOVIMIENTOS_CAJA: Record<string, string> = {
  DEPOSITO: 'Depósito',
  RETIRO: 'Retiro',
  PAGO: 'Pago en efectivo',
  REVERSO_DEPOSITO: 'Reverso de depósito',
  REVERSO_RETIRO: 'Reverso de retiro',
}
export const etiquetaMovimientoCaja = (codigo: string) => MOVIMIENTOS_CAJA[codigo.trim().toUpperCase()] ?? legible(codigo)

const TRATAMIENTOS: Record<string, string> = { GRAVADA: 'IVA', EXENTA: 'Exenta', NO_SUJETA: 'No sujeta' }

/** «IVA 15 %: $0,15» para la gravada; la exenta y la no sujeta no tienen valor de impuesto que mostrar */
export function describirImpuesto(impuesto: { tratamiento: string; porcentaje?: number | null; monto: number } | null | undefined) {
  if (!impuesto) return '—'
  const tratamiento = impuesto.tratamiento.trim().toUpperCase()
  const nombre = TRATAMIENTOS[tratamiento] ?? legible(impuesto.tratamiento)
  if (tratamiento !== 'GRAVADA') return nombre
  const porcentaje = impuesto.porcentaje == null ? '' : ` ${impuesto.porcentaje.toLocaleString('es-EC')} %`
  return `${nombre}${porcentaje}: ${formatearDinero(impuesto.monto)}`
}

/** El back marca como reimpresión toda impresión después de la primera */
export function resumenImpresiones(impresiones: { total: number; reimpresiones: number } | null | undefined) {
  if (!impresiones) return null
  if (impresiones.total === 0) return 'Sin imprimir'
  const veces = impresiones.total === 1 ? '1 vez' : `${impresiones.total} veces`
  if (impresiones.reimpresiones === 0) return `Impreso ${veces}`
  const reimpresiones = impresiones.reimpresiones === 1 ? '1 reimpresión' : `${impresiones.reimpresiones} reimpresiones`
  return `Impreso ${veces} (${reimpresiones})`
}

const DOCUMENTOS: Record<string, string> = { CED: 'Cédula', RUC: 'RUC', PAS: 'Pasaporte' }

/** «Cédula ****5675»: el número ya llega enmascarado desde el back */
export function documentoPersona(persona: { tipoDocumento?: string | null; documentoEnmascarado?: string | null }) {
  const tipo = persona.tipoDocumento?.trim()
  return [tipo ? DOCUMENTOS[tipo.toUpperCase()] ?? tipo : null, persona.documentoEnmascarado].filter(Boolean).join(' ') || '—'
}
