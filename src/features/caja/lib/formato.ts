import { translate, isMessage } from '@/shared/i18n/catalog'
import { LOCALES, type Language } from '@/shared/i18n/language-store'
import type { TonoInsignia } from '@/shared/ui'
import type { TipoMovimientoCaja } from '@/features/catalogos'
import type { CajaFisica, Dotacion, Jornada, MovimientoCaja } from '@/features/caja/api/caja.contract'

/* Cómo se muestran los datos de la ventanilla (sin UI, para poder probarlo aparte) */

const MONTO = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
/** La hora es la de la cooperativa (Ecuador), sin importar dónde esté el navegador */
const FECHA_HORA = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  hourCycle: 'h23',
  timeZone: 'America/Guayaquil',
})

/** La cooperativa opera solo en USD: «$1.234,50» */
export const formatearMonto = (valor: number, language: Language = 'es') => language === 'es' ? MONTO.format(valor) : new Intl.NumberFormat(LOCALES[language], { style: 'currency', currency: 'USD' }).format(valor)

/** «14 oct 2026, 17:15»; si no es una fecha válida se muestra tal cual */
export function formatearFechaHora(iso: string, language: Language = 'es') {
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? iso : language === 'es' ? FECHA_HORA.format(fecha) : new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', timeZone: 'America/Guayaquil' }).format(fecha)
}

const DIA_ECUADOR = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' })

/** La jornada se abrió otro día contable: el backend rechaza operarla hasta que se cierre (JORNADA_FUERA_DE_CORTE) */
export function jornadaSuperoCorte(jornada: Pick<Jornada, 'fechaHoraApertura' | 'estado'>, ahora = new Date()) {
  const apertura = new Date(jornada.fechaHoraApertura)
  return jornada.estado === 'ABIERTA' && !Number.isNaN(apertura.getTime()) && DIA_ECUADOR.format(apertura) !== DIA_ECUADOR.format(ahora)
}

export const ESTADO_JORNADA: Record<Jornada['estado'], { texto: string; tono: TonoInsignia }> = {
  ABIERTA: { texto: 'Abierta', tono: 'exito' },
  CERRADA: { texto: 'Cerrada', tono: 'neutro' },
  CANCELADA: { texto: 'Cancelada', tono: 'peligro' },
}

/** «CAJA-01» o, si el backend no trae código, «Ventanilla 7» */
export const nombreVentanilla = (caja: Pick<CajaFisica, 'idCajaFisica' | 'codigoCaja'>, language: Language = 'es') =>
  caja.codigoCaja?.trim() || translate(language, 'Ventanilla {id}', { id: caja.idCajaFisica })

const TIPOS_DOTACION: Record<string, string> = { INICIAL: 'Inicial', ADICIONAL: 'Adicional' }
export const etiquetaTipoDotacion = (tipo: string | null | undefined, language: Language = 'es') => {
  const propio = tipo ? TIPOS_DOTACION[tipo.trim().toUpperCase()] : 'Sin tipo'
  return propio && isMessage(propio) ? translate(language, propio) : propio ?? tipo ?? ''
}

/** Suma en centavos: 0,1 + 0,2 no debe dar 0,30000000000000004 */
export const totalDotado = (dotaciones: readonly Pick<Dotacion, 'monto'>[]) =>
  dotaciones.reduce((suma, { monto }) => suma + Math.round((monto ?? 0) * 100), 0) / 100

/** Ingreso (I) suma efectivo a la ventanilla, egreso (E) lo resta */
export function montoConSigno({ naturaleza, monto }: Pick<MovimientoCaja, 'naturaleza' | 'monto'>, language: Language = 'es') {
  if (monto == null) return '—'
  const signo = naturaleza?.trim().toUpperCase() === 'E' ? '−' : naturaleza?.trim().toUpperCase() === 'I' ? '+' : ''
  return `${signo}${formatearMonto(monto, language)}`
}

type TipoDeMovimiento = Pick<MovimientoCaja, 'idTipoMovimiento' | 'codigoTipoMovimiento'>
type NegocioCaja = Pick<MovimientoCaja, 'tipoTransaccion' | 'tipoOperacion'>
const CERTIFICADOS_CAJA: Record<string, string> = {
  Aporte_Certificado: 'Aporte a certificados',
  Redencion_Certificado: 'Redención de certificados en efectivo',
}

const tipoDe = (movimiento: TipoDeMovimiento, tipos: readonly TipoMovimientoCaja[]) =>
  tipos.find(
    (t) => t.idTipoMovimientoCaja === movimiento.idTipoMovimiento || (movimiento.codigoTipoMovimiento && t.codigo === movimiento.codigoTipoMovimiento),
  )

/** Descripción del catálogo de tipos de movimiento de caja; si no está, el código tal cual */
export function etiquetaTipoMovimiento(movimiento: TipoDeMovimiento & NegocioCaja, tipos: readonly TipoMovimientoCaja[], language: Language = 'es') {
  const negocio = CERTIFICADOS_CAJA[movimiento.tipoTransaccion ?? '']
  if (negocio) {
    const etiqueta = isMessage(negocio) ? translate(language, negocio) : negocio
    return movimiento.tipoOperacion === 'Reverso' ? translate(language, 'Reverso de {operacion}', { operacion: etiqueta.toLowerCase() }) : etiqueta
  }
  return tipoDe(movimiento, tipos)?.descripcion ?? movimiento.codigoTipoMovimiento ?? translate(language, 'Movimiento')
}

/** El código del movimiento, del propio movimiento o de su tipo en el catálogo */
export const codigoMovimiento = (movimiento: TipoDeMovimiento, tipos: readonly TipoMovimientoCaja[]) =>
  movimiento.codigoTipoMovimiento ?? tipoDe(movimiento, tipos)?.codigo ?? null

/** E7-07: el depósito y el retiro de ventanilla tienen comprobante; E7-08 suma el de su reverso, con el id del espejo */
const CON_COMPROBANTE = new Set(['DEPOSITO', 'RETIRO', 'REVERSO_DEPOSITO', 'REVERSO_RETIRO'])

export function tieneComprobante(movimiento: TipoDeMovimiento & Pick<MovimientoCaja, 'idTransaccion' | 'tipoTransaccion'>, tipos: readonly TipoMovimientoCaja[]) {
  const codigo = codigoMovimiento(movimiento, tipos)
  return movimiento.idTransaccion != null && (Object.hasOwn(CERTIFICADOS_CAJA, movimiento.tipoTransaccion ?? '') || !!codigo && CON_COMPROBANTE.has(codigo.trim().toUpperCase()))
}
