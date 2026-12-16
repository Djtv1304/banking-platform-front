import { formatearMonto } from '@/features/caja/lib/formato'
import { Aviso } from '@/shared/ui'

/** El ingreso dejó la ventanilla sobre su límite de efectivo: el backend dice cuánto devolver a la bóveda */
export function AvisoExcedente({ monto }: { monto: number | null | undefined }) {
  if (!monto) return null
  return (
    <Aviso>
      La ventanilla quedó {formatearMonto(monto)} sobre su límite de efectivo. Al cuadrar tu jornada se devuelve a la bóveda todo el efectivo de la caja, no
      solo este excedente.
    </Aviso>
  )
}
