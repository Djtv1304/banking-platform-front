import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useEffect, useRef } from 'react'

import { useAuthStore } from '@/features/auth'
import type { ComprobanteRetiro, Retiro } from '@/features/caja/api/retiro.contract'
import { useValoresDenominaciones } from '@/features/caja/hooks/useOperacionVentanilla'
import { NombreTipoPropio } from '@/features/caja/components/SelectorTipoPropio'
import { BotonComprobante } from '@/features/caja/components/BotonComprobante'
import { TablaPiezas } from '@/features/caja/components/TablaPiezas'
import { formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'
import { Button } from '@/shared/ui'

export function ResultadoRetiro({
  comprobante, numeroCuenta, retiro, alNuevo,
}: {
  comprobante: ComprobanteRetiro
  numeroCuenta: string
  retiro: Retiro
  alNuevo: () => void
}) {
  const language = useLanguage()
  const t = useTranslate()
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])
  const redencion = retiro.idRedencion !== undefined
  const puedeImprimir = useAuthStore(s => s.user?.permisos.includes('trx-comprobante'))
  const { valores } = useValoresDenominaciones()
  const piezas = comprobante.denominaciones?.length ? comprobante.denominaciones : retiro.desglose

  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="retiro-comprobante">
      <h2 ref={titulo} tabIndex={-1} id="retiro-comprobante" className="text-xl font-semibold text-heading">{redencion ? t("Pago de redención registrado") : t("Retiro registrado")}</h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <NombreTipoPropio nombre={comprobante.nombreTipoPropio} />
        <div>
          <dt className="text-sm text-muted-foreground">{t("Número de comprobante")}</dt>
          <dd className="font-semibold text-heading">{comprobante.numeroComprobante}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t("Cuenta")}</dt>
          <dd className="font-semibold text-heading">{numeroCuenta}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t("Monto entregado")}</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(comprobante.monto ?? retiro.monto, language)}</dd>
        </div>
        {typeof comprobante.comision === 'number' && (
          <div>
            <dt className="text-sm text-muted-foreground">{t("Comisión")}</dt>
            <dd className="font-semibold text-heading tabular-nums">{formatearMonto(comprobante.comision, language)}</dd>
          </div>
        )}
        {typeof comprobante.saldoDisponible === 'number' && (
          <div>
            <dt className="text-sm text-muted-foreground">{redencion ? t('Disponible después del pago') : t('Disponible después del retiro')}</dt>
            <dd className="font-semibold text-heading tabular-nums">{formatearMonto(comprobante.saldoDisponible, language)}</dd>
          </div>
        )}
        {comprobante.fechaHoraSistema && (
          <div>
            <dt className="text-sm text-muted-foreground">{t("Fecha y hora")}</dt>
            <dd className="font-semibold text-heading">{formatearFechaHora(comprobante.fechaHoraSistema, language)}</dd>
          </div>
        )}
      </dl>
      <section className="grid gap-2 border-t border-border pt-5" aria-labelledby="retiro-piezas">
        <h3 id="retiro-piezas" className="font-semibold text-heading">{t("Efectivo entregado")}</h3>
        <TablaPiezas titulo={t("Piezas entregadas")} desglose={piezas} valores={valores} />
      </section>
      <div className="flex flex-wrap items-start justify-end gap-3">
        {(!redencion || puedeImprimir) && <BotonComprobante idTransaccion={comprobante.idTransaccion} />}
        <Button onClick={alNuevo}>{redencion ? t("Nuevo pago de redención") : t("Nuevo retiro")}</Button>
      </div>
    </section>
  )
}
