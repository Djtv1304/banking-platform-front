import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import type { CertificadosVentanilla, MotivoAporte } from '@/features/caja/api/certificados.contract'
import { formatearMonto } from '@/features/caja/lib/formato'
export { esDeCertificados } from '@/features/cuenta/lib/formato'

/** Texto propio: el nombre oficial de la SEPS no usa el vocabulario de la aplicación */
export const MOTIVOS_APORTE = { NS: 'Cliente nuevo', CA: 'Aumento de aportes' } as const satisfies Record<MotivoAporte, string>

export interface LimitesAporte {
  /** Solo en el primer aporte */
  minimo: number | null
  maximo: number
}

export const limitesAporte = ({ estado, minimoPrimerAporte, montoAdicionalPermitido }: CertificadosVentanilla): LimitesAporte => ({
  minimo: estado === 'PendienteDeposito' && minimoPrimerAporte > 0 ? minimoPrimerAporte : null,
  maximo: montoAdicionalPermitido ?? 0,
})

/** Por qué la cuenta no puede recibir un aporte ahora; `null` si puede */
export function impedimentoAporte(certificados: CertificadosVentanilla, language: Language = 'es'): string | null {
  if (certificados.redencionPorPagar) return translate(language, 'Esta cuenta tiene una redención por pagar y no recibe aportes.')
  if (!['ACTIVA', 'Activa', 'PendienteDeposito'].includes(certificados.estado)) return translate(language, 'El estado de esta cuenta impide recibir aportes.')
  if (certificados.montoAdicionalPermitido === null) {
    return translate(language, 'No se puede calcular el tope de aportes: falta el capital social contable aplicable. Avisa a contabilidad.')
  }
  const { minimo, maximo } = limitesAporte(certificados)
  if (maximo === 0) return translate(language, 'El cliente ya alcanzó su tope de aportes.')
  if (minimo !== null && minimo > maximo) {
    return translate(language, 'El primer aporte exige {minimo} y el cliente solo puede aportar {maximo}.', { minimo: formatearMonto(minimo, language), maximo: formatearMonto(maximo, language) })
  }
  return null
}

/** Error del monto frente al tope y al mínimo, comparado en centavos */
export function errorMontoAporte(montoCentavos: number, { minimo, maximo }: LimitesAporte): string | null {
  if (montoCentavos > Math.round(maximo * 100)) return `El aporte supera el tope. Puedes recibir hasta ${formatearMonto(maximo)}.`
  if (minimo !== null && montoCentavos < Math.round(minimo * 100)) return `El primer aporte es de al menos ${formatearMonto(minimo)}.`
  return null
}
