import type { AutorizacionAporte, NuevaAutorizacion } from '@/features/cuenta/api/aportes-automaticos.api'
import { centavosDeTexto } from '@/shared/lib/monto'

/** Último día posible de una autorización: dos años, igual que en el servidor */
export function vigenciaMaxima(desde: string) {
  const [anio, mes, dia] = desde.split('-')
  return `${Number(anio) + 2}-${mes}-${mes === '02' && dia === '29' ? '28' : dia}`
}

/** 202701 → 2027-01 */
export const periodoLegible = (periodo: number) => `${Math.floor(periodo / 100)}-${String(periodo % 100).padStart(2, '0')}`

export interface CamposAporte {
  cuenta: string
  monto: string
  modalidad: AutorizacionAporte['modalidad']
  dia: string
  credito: string
  desde: string
  hasta: string
  archivo: string
}

/** Los datos para el servidor, o `null` si falta algo o no es válido */
export function autorizacionDesde(campos: CamposAporte, hoy: string): NuevaAutorizacion | null {
  const centavos = centavosDeTexto(campos.monto)
  const fija = campos.modalidad === 'DIA_FIJO'
  const dia = Number(campos.dia)
  if (!campos.cuenta || !campos.archivo || !centavos || !campos.desde || !campos.hasta) return null
  if (fija ? !Number.isInteger(dia) || dia < 1 || dia > 28 : !campos.credito) return null
  if (campos.desde < hoy || campos.hasta < campos.desde || campos.hasta > vigenciaMaxima(campos.desde)) return null
  return {
    idCuentaAhorro: Number(campos.cuenta),
    monto: (centavos / 100).toFixed(2),
    modalidad: campos.modalidad,
    dia: fija ? dia : null,
    idCredito: fija ? null : Number(campos.credito),
    vigenciaDesde: campos.desde,
    vigenciaHasta: campos.hasta,
    idArchivo: Number(campos.archivo),
  }
}
