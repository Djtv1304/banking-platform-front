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
