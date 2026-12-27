import { estadoCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { TablaCredito } from '@/features/credito/TablaCredito'

type CreditoCliente = {
  idCredito: number
  numeroCredito: string
  estado: string
  capitalPendiente: string
  titular: boolean
  garante: boolean
}

export function CarteraCliente({ idCliente }: Readonly<{ idCliente: number }>) {
  const t = useTranslate()
  const cartera = useQuery({
    queryKey: ['creditos', 'cartera-cliente', idCliente],
    queryFn: async () => (await apiClient.get<CreditoCliente[]>(`/api/v1/creditos/clientes/${idCliente}/cartera`)).data,
  })
  if (cartera.isPending) return <p role="status">{t("Cargando créditos…")}</p>
  if (cartera.isError) return <p role="alert">{t("No se pudieron consultar los créditos.")}</p>
  if (cartera.data.length === 0) return <p>{t("El cliente no tiene créditos ni garantías otorgadas en esta agencia.")}</p>
  return <TablaCredito
    caption={t("Créditos y garantías otorgadas")}
    columns={[t("Crédito"), t("Participación"), t("Estado"), t("Capital pendiente"), t("Acción")]}
    rows={cartera.data.map(credito => ({
      id: credito.idCredito,
      header: credito.numeroCredito,
      cells: [
        [credito.titular ? t('Titular') : null, credito.garante ? t('Garante') : null].filter(Boolean).join(' / '),
        estadoCredito(t, credito.estado),
        `USD ${credito.capitalPendiente}`,
        <Link className="text-link underline" to={`/creditos/seguimiento?credito=${credito.idCredito}`}
          state={{ cliente: idCliente }}>{t("Ver seguimiento")}</Link>,
      ],
    }))}
  />
}
