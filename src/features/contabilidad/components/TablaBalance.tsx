import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'

import { cn } from '@/shared/lib'
import type { CuentaBalance, TotalesBalance } from '@/features/contabilidad/api/libros.contract'
import { formatearSaldo } from '@/features/contabilidad/lib/cuenta-contable'
import { sangriaNivel } from '@/features/contabilidad/lib/libros'

const SANGRIA = ['pl-3', 'pl-7', 'pl-11', 'pl-15'] as const

interface TablaBalanceProps {
  cuentas: CuentaBalance[]
  totales: TotalesBalance
  /** Ruta del libro mayor de cada cuenta */
  enlaceMayor: (codigoCuenta: string) => string
}

/** E4-02 · Filas del balance en orden de código, con sangría por nivel y la suma de débitos y créditos */
export function TablaBalance({ cuentas, totales, enlaceMayor }: TablaBalanceProps) {
  const t = useTranslate()
  const language = useLanguage()
  return (
    <div className="overflow-x-auto">
      <table aria-label={t("Cuentas del balance de comprobación")} className="w-full min-w-[880px] text-left text-sm">
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-3 font-medium">{t("Cuenta")}</th>
            <th scope="col" className="px-3 py-3 text-right font-medium">{t("Saldo inicial")}</th>
            <th scope="col" className="px-3 py-3 text-right font-medium">{t("Débitos")}</th>
            <th scope="col" className="px-3 py-3 text-right font-medium">{(language === 'en' ? 'Credits' : 'Créditos')}</th>
            <th scope="col" className="px-3 py-3 text-right font-medium">{t("Saldo final")}</th>
          </tr>
        </thead>
        <tbody>
          {cuentas.map(c => {
            const resaltada = c.nivel <= 2
            return (
              <tr key={c.idCuentaContable} className="border-b border-border">
                <th scope="row" className={cn('py-3 pr-3 text-left font-normal text-heading', SANGRIA[sangriaNivel(c.nivel)], resaltada && 'font-semibold')}>
                  <Link to={enlaceMayor(c.codigoCuenta)} aria-label={t('Ver el libro mayor de {codigo} {nombre}', { codigo: c.codigoCuenta, nombre: c.nombreCuenta })} className="rounded-md text-link tabular-nums underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                    {c.codigoCuenta}
                  </Link>{' '}
                  {c.nombreCuenta}
                </th>
                <td className={cn('px-3 py-3 text-right text-heading tabular-nums', resaltada && 'font-semibold')}>{formatearSaldo(c.saldoInicial)}</td>
                <td className={cn('px-3 py-3 text-right text-heading tabular-nums', resaltada && 'font-semibold')}>{formatearSaldo(c.debitos)}</td>
                <td className={cn('px-3 py-3 text-right text-heading tabular-nums', resaltada && 'font-semibold')}>{formatearSaldo(c.creditos)}</td>
                <td className={cn('px-3 py-3 text-right text-heading tabular-nums', resaltada && 'font-semibold')}>{formatearSaldo(c.saldoFinal)}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot className="border-t-2 border-border font-bold text-heading">
          <tr>
            <th scope="row" className="px-3 py-3 text-left">{t("Sumas")}</th>
            <td className="px-3 py-3" />
            <td className="px-3 py-3 text-right tabular-nums">{formatearSaldo(totales.debitos)}</td>
            <td className="px-3 py-3 text-right tabular-nums">{formatearSaldo(totales.creditos)}</td>
            <td className="px-3 py-3" />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
