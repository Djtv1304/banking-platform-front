import { Aviso, Badge } from '@/shared/ui'
import { MAYOR_RANGO_MAX_DIAS, type BalanceComprobacion } from '@/features/contabilidad/api/libros.contract'
import { CifraLibro } from '@/features/contabilidad/components/CamposLibros'
import { TablaBalance } from '@/features/contabilidad/components/TablaBalance'
import { formatearFechaAsiento } from '@/features/contabilidad/lib/asientos'
import { formatearSaldo } from '@/features/contabilidad/lib/cuenta-contable'
import { descuadresBalance, enlaceMayor, etiquetaNivel } from '@/features/contabilidad/lib/libros'

interface ResultadoBalanceProps {
  balance: BalanceComprobacion
  agencias: ReadonlyMap<string, string>
}

/** E4-02 · Cabecera, ecuación contable al cierre del rango y filas del balance */
export function ResultadoBalance({ balance, agencias }: ResultadoBalanceProps) {
  const { totales } = balance
  const descuadre = descuadresBalance(totales)
  const rango = { fechaDesde: balance.fechaDesde, fechaHasta: balance.fechaHasta }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-heading">
            Del {formatearFechaAsiento(balance.fechaDesde)} al {formatearFechaAsiento(balance.fechaHasta)}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {etiquetaNivel(balance.nivel)} · {balance.idAgencia ? agencias.get(balance.idAgencia) ?? balance.idAgencia : 'Todas las agencias'}
          </p>
        </div>
        <Badge variant={totales.cuadra ? 'secondary' : 'destructive'} className="text-sm">
          {totales.cuadra ? 'Cuadra' : 'No cuadra'}
        </Badge>
      </div>

      {!totales.cuadra && (
        <Aviso tono="error">
          {descuadre.sumas !== 0 && <span>Los débitos y los créditos difieren en {formatearSaldo(Math.abs(descuadre.sumas))}.</span>}
          {descuadre.ecuacion !== 0 && <span>Activo − (Pasivo + Patrimonio + Resultado) = {formatearSaldo(descuadre.ecuacion)}.</span>}
        </Aviso>
      )}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <CifraLibro titulo="Activo" valor={totales.activo} />
        <CifraLibro titulo="Pasivo" valor={totales.pasivo} />
        <CifraLibro titulo="Patrimonio" valor={totales.patrimonio} />
        <CifraLibro titulo="Resultado (ingresos − gastos)" valor={totales.resultado} />
      </dl>

      {balance.cuentas.length === 0 ? (
        <Aviso>No hay saldos ni movimientos contabilizados hasta esta fecha.</Aviso>
      ) : (
        <TablaBalance cuentas={balance.cuentas} totales={totales} enlaceMayor={codigo => enlaceMayor(codigo, rango, MAYOR_RANGO_MAX_DIAS)} />
      )}
    </div>
  )
}
