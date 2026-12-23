import { etiquetaContable } from '@/features/contabilidad/lib/etiquetas'
import type { ApiError } from '@/shared/api'
import type { Agencia } from '@/features/catalogos'
import {
  ASIENTOS_PAGE_SIZE,
  type Asiento,
  type CampoOrdenAsiento,
  type MovimientoAsiento,
} from '@/features/contabilidad/api/asientos.contract'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { formatearSaldo } from '@/features/contabilidad/lib/cuenta-contable'
import { MENSAJES_RANGO, rangoMesActual } from '@/features/contabilidad/lib/libros'
import { esNoDisponible } from '@/features/contabilidad/lib/mensajes'

/* Filtros, orden, paginación, cuadre y mensajes de la consulta de asientos (sin UI) */

export interface FiltrosAsientos {
  /** `YYYY-MM-DD`; el backend exige las dos */
  fechaDesde: string
  fechaHasta: string
  origen: string
  idAgencia: string
  estado: string
  /** Asientos con al menos una línea en esa cuenta */
  idCuentaContable?: number
  /** Número completo */
  numeroAsiento?: string
  montoMin?: number
  montoMax?: number
}

/** Abre con el mes en curso, como el libro mayor, y sin más filtros */
export const filtrosAsientosIniciales = (hoy = new Date()): FiltrosAsientos => ({ ...rangoMesActual(hoy), origen: '', idAgencia: '', estado: '' })

export interface OrdenAsientos {
  campo: CampoOrdenAsiento
  direccion: 'asc' | 'desc'
}

/** El que usa el backend cuando no llega `sort` */
export const ORDEN_ASIENTOS_INICIAL: OrdenAsientos = { campo: 'fechaAsiento', direccion: 'desc' }

/** Un día calendario real en formato `YYYY-MM-DD` (el borrador a medias de FechaInput no lo es) */
export function esFechaIsoValida(valor: string) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor)
  if (!partes) return false
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])]
  const fecha = new Date(Date.UTC(anio, mes - 1, dia))
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia
}

/** Query params de CON-04: el rango siempre y los demás filtros solo con valor; `sort` solo si cambia el orden de partida */
export function armarParametrosAsientos(filtros: FiltrosAsientos, page: number, orden: OrdenAsientos) {
  const params: Record<string, string> = {
    fechaDesde: filtros.fechaDesde,
    fechaHasta: filtros.fechaHasta,
    page: String(page),
    pageSize: String(ASIENTOS_PAGE_SIZE),
  }
  if (filtros.origen) params.origen = filtros.origen
  if (filtros.idAgencia) params.idAgencia = filtros.idAgencia
  if (filtros.estado) params.estado = filtros.estado
  if (filtros.idCuentaContable !== undefined) params.idCuentaContable = String(filtros.idCuentaContable)
  if (filtros.numeroAsiento) params.numeroAsiento = filtros.numeroAsiento
  if (filtros.montoMin !== undefined) params.montoMin = filtros.montoMin.toFixed(2)
  if (filtros.montoMax !== undefined) params.montoMax = filtros.montoMax.toFixed(2)
  if (orden.campo !== ORDEN_ASIENTOS_INICIAL.campo || orden.direccion !== ORDEN_ASIENTOS_INICIAL.direccion) {
    params.sort = `${orden.campo},${orden.direccion}`
  }
  return params
}

/** Primer clic en una columna: ascendente (descendente en la fecha); otro clic en la misma: invierte */
export function alternarOrden(actual: OrdenAsientos, campo: CampoOrdenAsiento): OrdenAsientos {
  if (actual.campo === campo) return { campo, direccion: actual.direccion === 'asc' ? 'desc' : 'asc' }
  return { campo, direccion: campo === 'fechaAsiento' || campo === 'totalDebito' ? 'desc' : 'asc' }
}

export const totalPaginasAsientos = (total: number, pageSize = ASIENTOS_PAGE_SIZE) => Math.max(1, Math.ceil(total / pageSize))

/** «Página 2 de 3 · 45 asientos» */
export const resumenPaginacionAsientos = (page: number, total: number, pageSize = ASIENTOS_PAGE_SIZE) =>
  `Página ${page} de ${totalPaginasAsientos(total, pageSize)} · ${total} ${total === 1 ? 'asiento' : 'asientos'}`

type LineaMonto = Pick<MovimientoAsiento, 'tipoMovimiento' | 'monto'>

const aCentavos = (valor: number) => Math.round(valor * 100)

export interface TotalesAsiento {
  debitos: number
  creditos: number
  /** Débitos = créditos, comparados en centavos para no arrastrar error de coma flotante */
  cuadra: boolean
}

/** Suma las líneas por tipo de movimiento; un tipo desconocido no suma a ninguna columna */
export function totalesDeLineas(lineas: readonly LineaMonto[]): TotalesAsiento {
  let debitos = 0
  let creditos = 0
  for (const { tipoMovimiento, monto } of lineas) {
    const tipo = tipoMovimiento.trim().toUpperCase()
    if (tipo === 'DEBITO') debitos += aCentavos(monto)
    else if (tipo === 'CREDITO') creditos += aCentavos(monto)
  }
  return { debitos: debitos / 100, creditos: creditos / 100, cuadra: debitos === creditos }
}

/**
 * El asiento cuadra si sus líneas y su cabecera cuadran entre sí: débitos = créditos y las sumas de
 * las líneas coinciden con los totales de la cabecera.
 */
export function cuadreAsiento(asiento: Pick<Asiento, 'totalDebito' | 'totalCredito'> & { detalle: readonly LineaMonto[] }) {
  const lineas = totalesDeLineas(asiento.detalle)
  const cabeceraCuadra = aCentavos(asiento.totalDebito) === aCentavos(asiento.totalCredito)
  const lineasCoinciden =
    aCentavos(lineas.debitos) === aCentavos(asiento.totalDebito) &&
    aCentavos(lineas.creditos) === aCentavos(asiento.totalCredito)
  return { ...lineas, cuadra: lineas.cuadra && cabeceraCuadra && lineasCoinciden }
}

/** Por qué no cuadra un asiento, para el aviso del detalle; null si cuadra */
export function motivoDescuadre(asiento: Pick<Asiento, 'totalDebito' | 'totalCredito'> & { detalle: readonly LineaMonto[] }) {
  const cuadre = cuadreAsiento(asiento)
  if (cuadre.cuadra) return null
  if (!totalesDeLineas(asiento.detalle).cuadra) {
    return `Los débitos (${formatearSaldo(cuadre.debitos)}) y los créditos (${formatearSaldo(cuadre.creditos)}) de las líneas no son iguales.`
  }
  if (aCentavos(asiento.totalDebito) !== aCentavos(asiento.totalCredito)) {
    return `El total de débito (${formatearSaldo(asiento.totalDebito)}) y el de crédito (${formatearSaldo(asiento.totalCredito)}) de la cabecera no son iguales.`
  }
  return 'Las líneas no suman lo mismo que los totales de la cabecera.'
}

/** Código de cuenta y, si el plan ya está cargado, su nombre: «110105 · Caja general» */
export const etiquetaCuenta = (codigoCuenta: string, nombre: string | undefined) =>
  nombre ? `${codigoCuenta} · ${nombre}` : codigoCuenta

/** «2026-11-16» → «16/11/2026» sin pasar por Date (no hay zona horaria que lo corra un día) */
export function formatearFechaAsiento(iso: string) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : iso
}

/** «2026-12-15T17:30:12» (hora de Ecuador, sin zona) → «15/12/2026 17:30», también sin pasar por Date */
export function formatearFechaHoraAsiento(valor: string) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(valor)
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]} ${partes[4]}:${partes[5]}` : formatearFechaAsiento(valor)
}

/** #456 · Quién registró o aprobó: el nombre si el backend lo trae; si no, el id */
export function etiquetaUsuarioAsiento(nombre: string | null | undefined, id: number | null | undefined) {
  if (nombre?.trim()) return nombre.trim()
  return id == null ? null : `Usuario n.º ${id}`
}

/** «PENDIENTE_APROBACION» → «Pendiente de aprobación»; conserva los códigos desconocidos */
export const etiquetaTexto = (valor: string) => valor.trim() ? etiquetaContable(valor) : '—'

export const etiquetaEstadoAsiento = etiquetaTexto
export const etiquetaOrigenAsiento = etiquetaTexto

export type TonoEstadoAsiento = 'exito' | 'advertencia' | 'apagado' | 'neutro'

const estadoNormalizado = (estado: string) => estado.trim().toUpperCase()

/**
 * Contabilizado en éxito; reversado en advertencia (ya no cuenta, lo deja sin efecto su reverso);
 * anulado apagado (no afecta los saldos); cualquier otro valor, neutro con su texto tal cual.
 */
export function tonoEstadoAsiento(estado: string): TonoEstadoAsiento {
  switch (estadoNormalizado(estado)) {
    case 'CONTABILIZADO':
      return 'exito'
    case 'REVERSADO':
      return 'advertencia'
    case 'ANULADO':
      return 'apagado'
    default:
      return 'neutro'
  }
}

export const esAsientoAnulado = (estado: string) => estadoNormalizado(estado) === 'ANULADO'

export const esAsientoReversado = (estado: string) => estadoNormalizado(estado) === 'REVERSADO'

/**
 * `idAsientoReversion` lo trae el asiento de REVERSO y apunta al asiento original que reversa; el
 * original (REVERSADO) lo trae en null. No sirve para saber si un asiento fue reversado.
 */
export const esReverso = (asiento: Pick<Asiento, 'idAsientoReversion'>) => asiento.idAsientoReversion !== null

export const MENSAJE_ASIENTO_ANULADO = 'Asiento anulado: no afecta los saldos del plan de cuentas.'

export const MENSAJE_ASIENTO_REVERSADO = 'Este asiento fue reversado; su reverso lo deja sin efecto.'

export const MENSAJE_CUENTA_DE_GRUPO = 'Cuenta de grupo: según el catálogo de la SEPS no debería recibir movimientos.'

/** Ids de las cuentas del plan que no admiten movimientos (`esImputable === false`) */
export const idsCuentasDeGrupo = (plan: readonly Pick<CuentaContable, 'idCuentaContable' | 'esImputable'>[]) =>
  new Set(plan.filter((cuenta) => !cuenta.esImputable).map((cuenta) => cuenta.idCuentaContable))

/** Una cuenta que no está en el plan cargado no se marca: no se sabe si es de grupo */
export const lineaEnCuentaDeGrupo = (linea: Pick<MovimientoAsiento, 'idCuentaContable'>, cuentasDeGrupo: ReadonlySet<number>) =>
  cuentasDeGrupo.has(linea.idCuentaContable)

export const hayLineasEnCuentasDeGrupo = (lineas: readonly Pick<MovimientoAsiento, 'idCuentaContable'>[], cuentasDeGrupo: ReadonlySet<number>) =>
  lineas.some((linea) => lineaEnCuentaDeGrupo(linea, cuentasDeGrupo))

/** «001 · Matriz»; hoy CAT-06 puede usar el código como nombre: entonces solo el código */
export const etiquetaAgencia = ({ idAgencia, nombre }: Pick<Agencia, 'idAgencia' | 'nombre'>) =>
  nombre && nombre !== idAgencia ? `${idAgencia} · ${nombre}` : idAgencia

export const MENSAJE_ASIENTOS_NO_DISPONIBLE = 'La consulta de asientos todavía no está disponible en el servidor.'

const MENSAJES: Record<string, string> = {
  ...MENSAJES_RANGO,
  FECHA_INVALIDA: 'La fecha no es válida. Revisa el día, el mes y el año.',
  RANGO_MONTO_INVALIDO: 'El monto máximo no puede ser menor que el mínimo.',
  ORDEN_INVALIDO: 'No se puede ordenar por esa columna.',
  PARAMETRO_INVALIDO: 'Uno de los filtros no es válido. Revísalos e inténtalo de nuevo.',
  ASIENTO_NO_ENCONTRADO: 'El asiento ya no existe. Vuelve a consultar la lista.',
}

export function mensajeErrorAsientos(error: ApiError, traducir: (texto: string) => string = texto => texto) {
  if (esNoDisponible(error)) return traducir(MENSAJE_ASIENTOS_NO_DISPONIBLE)
  if (error.status === 403) return traducir('Tu rol no tiene acceso a los asientos contables.')
  return Object.hasOwn(MENSAJES, error.code) ? traducir(MENSAJES[error.code]) : error.message
}
