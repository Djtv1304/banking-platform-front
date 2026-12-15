import { formatearMonto } from '@/features/caja/lib/formato'
import { Aviso } from '@/shared/ui'

/** El ingreso dejó la ventanilla sobre su límite de efectivo: el backend dice cuánto devolver a la bóveda */
export function AvisoExcedente({ monto }: { monto: number | null | undefined }) {
  if (!monto) return null
  return <Aviso>Devuelve {formatearMonto(monto)} de excedente a la bóveda.</Aviso>
}
