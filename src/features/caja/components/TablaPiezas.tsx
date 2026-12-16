import { etiquetaValor, formatearCantidad } from '@/features/boveda'
import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import { formatearMonto } from '@/features/caja/lib/formato'
import { TablaPiezas as Tabla } from '@/shared/ui'

interface TablaPiezasProps {
  titulo: string
  desglose: readonly PiezaDotacion[]
  valores: ReadonlyMap<number, number>
}

export function TablaPiezas({ titulo, desglose, valores }: TablaPiezasProps) {
  return (
    <Tabla
      titulo={titulo}
      filas={desglose.map((pieza) => {
        const valor = valores.get(pieza.idDenominacion)
        return {
          clave: pieza.idDenominacion,
          denominacion: valor !== undefined ? etiquetaValor(valor) : `Denominación ${pieza.idDenominacion}`,
          piezas: formatearCantidad(pieza.cantidad),
          subtotal: valor !== undefined ? formatearMonto((Math.round(valor * 100) * pieza.cantidad) / 100) : '—',
        }
      })}
    />
  )
}
