import type { Solicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { formatCurrency } from '@/shared/i18n/formats'
import { nombreCampo } from '@/shared/ui/comparador-cambios'
export function responsable(s: Solicitud['solicitante']) { return `${s.nombre ?? s.sujeto}${s.idInterno != null ? `(${s.idInterno})` : ''}` }

const camposParametro: Record<string, string> = {
  cancelado: 'Valor programado',
  anterior: 'Valor anterior',
  estado: 'Estado',
  vigenciaHasta: 'Fin de vigencia',
  limiteEfectivoCaja: 'Límite máximo de efectivo',
}

export const presentacionCancelacionParametro = {
  campo: (clave: string) => camposParametro[clave] ?? nombreCampo(clave),
  valor: (clave: string, valor: string) => clave === 'estado' ? ({ A: 'Activo', C: 'Cancelado' }[valor]) : undefined,
}

export const presentacionLimiteEfectivo = {
  campo: presentacionCancelacionParametro.campo,
  valor: (clave: string, valor: string) => clave === 'limiteEfectivoCaja' && /^\d+(\.\d+)?$/.test(valor)
    ? formatCurrency('es', Number(valor), 'USD') : undefined,
}

export function valorProgramadoCancelacion(antes: Record<string, unknown>) {
  const valor = antes.cancelado
  if (!valor || typeof valor !== 'object' || !('valor' in valor) || typeof valor.valor !== 'string') return null
  const fecha = 'vigenciaDesde' in valor && typeof valor.vigenciaDesde === 'string' ? valor.vigenciaDesde : null
  return { valor: valor.valor, fecha }
}

/** E1-11 · PAR-EDITAR sobre LimiteOperacion: antes es el límite vigente (vacío en un alta) y después, el propuesto */
const camposLimiteOperacion: Record<string, string> = {
  idLimiteOperacion: 'Límite',
  codigoTipoTransaccion: 'Tipo de transacción',
  idCanal: 'Canal',
  grupoId: 'Grupo',
  idAgencia: 'Agencia',
  montoRequiereAprobacion: 'Pide aprobación desde',
  montoMaximoOperacion: 'Máximo por operación',
  montoMaximoDiario: 'Máximo diario',
  vigenciaDesde: 'Vigente desde',
  vigenciaHasta: 'Vigente hasta',
  estado: 'Estado',
}
const MONTOS_LIMITE = new Set(['montoRequiereAprobacion', 'montoMaximoOperacion', 'montoMaximoDiario'])

export const presentacionLimiteOperacion = {
  campo: (clave: string) => camposLimiteOperacion[clave] ?? nombreCampo(clave),
  valor: (clave: string, valor: string) => MONTOS_LIMITE.has(clave) && /^\d+(\.\d+)?$/.test(valor)
    ? formatCurrency('es', Number(valor), 'USD') : undefined,
}

export const esLimiteOperacion = (s: Pick<Solicitud, 'codigoTransaccion' | 'tipoObjetivo'>) =>
  s.codigoTransaccion === 'PAR-EDITAR' && s.tipoObjetivo === 'LimiteOperacion'

/** «Límite operativo · Retiro · canal 1 · agencia 001»; el id del objetivo es un hash del alcance y no se muestra */
export function objetivoLimiteOperacion(despues: Record<string, unknown>, nuevo: boolean) {
  const tipo = typeof despues.codigoTipoTransaccion === 'string' ? despues.codigoTipoTransaccion.replaceAll('_', ' ') : null
  const canal = typeof despues.idCanal === 'number' ? `canal ${despues.idCanal}` : null
  const alcance = typeof despues.idAgencia === 'string' ? `agencia ${despues.idAgencia}` : 'global'
  return [nuevo ? 'Nuevo límite operativo' : 'Cambio de límite operativo', tipo, canal, alcance].filter(Boolean).join(' · ')
}

/** E7-08 · TRX-REVERSAR congela el estado de la original y la jornada de quien pidió el reverso */
const camposReverso: Record<string, string> = {
  estado: 'Estado de la transacción',
  jornadaSolicitante: 'Jornada de caja de quien lo solicita',
}

export const presentacionReverso = {
  campo: (clave: string) => camposReverso[clave] ?? nombreCampo(clave),
}

export const esReversoTransaccion = (s: Pick<Solicitud, 'codigoTransaccion' | 'tipoObjetivo'>) =>
  s.codigoTransaccion === 'TRX-REVERSAR' && s.tipoObjetivo === 'Transaccion'

/** E7-16 · RET-EJECUTAR congela la retención (estado y monto) y propone dejarla Ejecutada; el objetivo es «cuenta:retención» */
const camposPagoJudicial: Record<string, string> = {
  estado: 'Estado de la retención',
  monto: 'Monto retenido',
}
const ESTADOS_RETENCION: Record<string, string> = { Activa: 'Activa', Ejecutada: 'Pagada por orden judicial' }

export const presentacionPagoJudicial = {
  campo: (clave: string) => camposPagoJudicial[clave] ?? nombreCampo(clave),
  valor: (clave: string, valor: string) => clave === 'monto' && /^\d+(\.\d+)?$/.test(valor)
    ? formatCurrency('es', Number(valor), 'USD')
    : clave === 'estado' ? ESTADOS_RETENCION[valor] : undefined,
}

export const esPagoJudicial = (s: Pick<Solicitud, 'codigoTransaccion' | 'tipoObjetivo'>) =>
  s.codigoTransaccion === 'RET-EJECUTAR' && s.tipoObjetivo === 'Retencion'

export function objetivoPagoJudicial(idObjetivo: string) {
  const [cuenta, retencion] = idObjetivo.split(':')
  return retencion ? `Pago judicial de la retención ${retencion} de la cuenta ${cuenta}` : `Pago judicial de la retención ${idObjetivo}`
}
