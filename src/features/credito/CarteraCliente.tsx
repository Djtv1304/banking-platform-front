import { Link } from 'react-router'

import { useCarteraCliente, type CreditoCliente } from '@/features/credito/cartera.api'
import { TablaCredito } from '@/features/credito/TablaCredito'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Button, Cargando, EstadoPantalla } from '@/shared/ui'

export function CarteraCliente({ idCliente }: Readonly<{ idCliente: number }>) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const moneda = new Intl.NumberFormat(LOCALES[useLanguage()], { style: 'currency', currency: 'USD' })
  const cartera = useCarteraCliente(idCliente)
  if (cartera.isPending) return <Cargando texto={t("Cargando créditos…")} />
  if (cartera.isError) return <EstadoPantalla estado="error" titulo={t("No se pudieron consultar los créditos.")} error={cartera.error} reintentar={() => void cartera.refetch()} />
  if (cartera.data.length === 0) return <EstadoPantalla estado="vacio" titulo={t("Sin créditos ni garantías")}
    descripcion={t("El cliente no tiene créditos ni garantías otorgadas en esta agencia.")} />

  const tabla = (titulo: string, creditos: CreditoCliente[], vacio: string) => creditos.length === 0
    ? <section className="grid gap-1 rounded-xl border border-border px-4 py-3"><h3 className="text-sm font-semibold text-heading">{titulo}</h3>
      <p className="text-sm text-muted-foreground">{vacio}</p></section>
    : <TablaCredito caption={titulo}
      columns={[t("Crédito"), t("Número interno"), t("Estado"), t("Capital pendiente"), t("Acción")]}
      rows={creditos.map(credito => ({
        id: credito.idCredito,
        header: credito.numeroCredito,
        cells: [
          credito.idCredito,
          localize(credito.estado),
          moneda.format(Number(credito.capitalPendiente)),
          <Button asChild variant="outline"><Link to={`/creditos/seguimiento?credito=${credito.idCredito}`} state={{ cliente: idCliente }}
            aria-label={t("Ver seguimiento de {credito}", { credito: credito.numeroCredito })}>{t("Ver seguimiento")}</Link></Button>,
        ],
      }))} />
  return <div className="grid min-w-0 grid-cols-1 gap-4">
    {tabla(t("Créditos a su nombre"), cartera.data.filter(c => c.titular), t("No tiene créditos a su nombre en esta agencia."))}
    {tabla(t("Créditos que garantiza"), cartera.data.filter(c => c.garante), t("No garantiza créditos de esta agencia."))}
  </div>
}
