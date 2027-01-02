import type { VistaPreviaReverso as Vista } from '@/features/caja/api/reverso-vista.contract'
import { formatearMonto } from '@/features/caja/lib/formato'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

/** PAR-I05 · Cómo quedan la cuenta y la contabilidad si se aprueba el reverso */
export function VistaPreviaReverso({ vista }: { vista: Vista }) {
  const language = useLanguage()
  const t = useTranslate()
  const monto = (valor: number) => formatearMonto(valor, language)
  return (
    <section aria-label={t('Resultado del reverso')} className="grid gap-4 rounded-2xl border border-border p-4">
      {vista.cuentas.map((cuenta) => (
        <dl key={cuenta.idCuenta} className="grid gap-x-6 gap-y-3 sm:grid-cols-4">
          <Dato etiqueta={t('Cuenta')} valor={cuenta.numeroCuenta} />
          <Dato etiqueta={t('Saldo actual')} valor={monto(cuenta.saldoActual)} />
          <Dato etiqueta={t('Saldo después del reverso')} valor={monto(cuenta.saldoResultante)} />
          <Dato etiqueta={t('Ajuste de interés')} valor={monto(cuenta.ajusteInteres)} />
        </dl>
      ))}
      {vista.asientos.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('Asiento contable del reverso')}</caption>
            <thead className="text-left text-muted-foreground">
              <tr>
                <th scope="col" className="py-1 pr-4 font-normal">{t('Cuenta contable')}</th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">{t('Debe')}</th>
                <th scope="col" className="py-1 text-right font-normal">{t('Haber')}</th>
              </tr>
            </thead>
            {vista.asientos.map((asiento, indice) => (
              <tbody key={`${asiento.origen}-${indice}`} className="border-t border-border">
                {asiento.lineas.map((linea) => (
                  <tr key={`${linea.codigoCuenta}-${linea.tipoMovimiento}`}>
                    <td className="py-1 pr-4">{linea.codigoCuenta} · {linea.nombreCuenta}</td>
                    <td className="py-1 pr-4 text-right tabular-nums">{linea.tipoMovimiento === 'DEBITO' && monto(linea.monto)}</td>
                    <td className="py-1 text-right tabular-nums">{linea.tipoMovimiento === 'CREDITO' && monto(linea.monto)}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </section>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="font-medium text-heading tabular-nums">{valor}</dd>
    </div>
  )
}
