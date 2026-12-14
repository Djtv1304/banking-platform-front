import type { Solicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { formatearMonto } from '@/features/caja/lib/formato'
import { nombreCampo } from '@/shared/ui/comparador-cambios'
export function responsable(s: Solicitud['solicitante']) { return `${s.nombre ?? s.sujeto}${s.idInterno != null ? `(${s.idInterno})` : ''}` }

export const presentacionLimiteEfectivo = {
  campo: (clave: string) => clave === 'limiteEfectivoCaja' ? 'Límite máximo de efectivo' : nombreCampo(clave),
  valor: (clave: string, valor: string) => clave === 'limiteEfectivoCaja' && /^\d+(\.\d+)?$/.test(valor)
    ? formatearMonto(Number(valor)) : undefined,
}
