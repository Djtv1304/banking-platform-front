import type { MovimientoMayor } from '@/features/contabilidad/api/libros.contract'
import { formatearFechaAsiento } from '@/features/contabilidad/lib/asientos'
import { formatearSaldo } from '@/features/contabilidad/lib/cuenta-contable'
import { esDebito } from '@/features/contabilidad/lib/libros'

interface TablaMayorProps {
  movimientos: MovimientoMayor[]
  /** En el mayor de un grupo cada línea dice de qué subcuenta es */
  mostrarCuenta: boolean
  agencias: ReadonlyMap<string, string>
  onVerAsiento: (idAsiento: number) => void
}

/** E4-02 · Líneas del mayor en orden de fecha con el saldo después de cada una */
export function TablaMayor({ movimientos, mostrarCuenta, agencias, onVerAsiento }: TablaMayorProps) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="Movimientos del libro mayor" className="w-full min-w-[960px] text-left text-sm">
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-3 font-medium">Fecha</th>
            <th scope="col" className="px-3 py-3 font-medium">Asiento</th>
            <th scope="col" className="px-3 py-3 font-medium">Concepto</th>
            {mostrarCuenta && <th scope="col" className="px-3 py-3 font-medium">Cuenta</th>}
            <th scope="col" className="px-3 py-3 font-medium">Agencia</th>
            <th scope="col" className="px-3 py-3 text-right font-medium">Débito</th>
            <th scope="col" className="px-3 py-3 text-right font-medium">Crédito</th>
            <th scope="col" className="px-3 py-3 text-right font-medium">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {movimientos.map((m, posicion) => (
            <tr key={`${m.idAsientoContable}-${posicion}`} className="border-b border-border">
              <td className="px-3 py-3 whitespace-nowrap text-heading">{formatearFechaAsiento(m.fechaAsiento)}</td>
              <th scope="row" className="px-3 py-3 text-left font-medium whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onVerAsiento(m.idAsientoContable)}
                  aria-label={`Ver el asiento ${m.numeroAsiento}`}
                  className="rounded-md text-link underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {m.numeroAsiento}
                </button>
              </th>
              <td className="max-w-72 px-3 py-3 text-heading">
                <span className="line-clamp-2" title={m.concepto}>{m.concepto}</span>
              </td>
              {mostrarCuenta && <td className="px-3 py-3 whitespace-nowrap text-heading tabular-nums">{m.codigoCuenta}</td>}
              <td className="px-3 py-3 whitespace-nowrap text-heading">{m.idAgencia ? agencias.get(m.idAgencia) ?? m.idAgencia : '—'}</td>
              <td className="px-3 py-3 text-right text-heading tabular-nums">{esDebito(m.tipoMovimiento) ? formatearSaldo(m.monto) : ''}</td>
              <td className="px-3 py-3 text-right text-heading tabular-nums">{esDebito(m.tipoMovimiento) ? '' : formatearSaldo(m.monto)}</td>
              <td className="px-3 py-3 text-right font-medium text-heading tabular-nums">{formatearSaldo(m.saldoAcumulado)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
