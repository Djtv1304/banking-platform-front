import { etiquetaValor, formatearCantidad } from '@/features/boveda'
import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import { formatearMonto } from '@/features/caja/lib/formato'

interface TablaPiezasProps {
  titulo: string
  desglose: readonly PiezaDotacion[]
  valores: ReadonlyMap<number, number>
}

export function TablaPiezas({ titulo, desglose, valores }: TablaPiezasProps) {
  return (
    <table className="w-full max-w-md text-left text-sm">
      <caption className="sr-only">{titulo}</caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1.5 pr-4 font-medium">Denominación</th>
          <th scope="col" className="py-1.5 pr-4 text-right font-medium">Piezas</th>
          <th scope="col" className="py-1.5 text-right font-medium">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        {desglose.map((pieza) => {
          const valor = valores.get(pieza.idDenominacion)
          return (
            <tr key={pieza.idDenominacion} className="border-t border-border">
              <td className="py-1.5 pr-4">{valor !== undefined ? etiquetaValor(valor) : `Denominación ${pieza.idDenominacion}`}</td>
              <td className="py-1.5 pr-4 text-right tabular-nums">{formatearCantidad(pieza.cantidad)}</td>
              <td className="py-1.5 text-right tabular-nums">{valor !== undefined ? formatearMonto((Math.round(valor * 100) * pieza.cantidad) / 100) : '—'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
