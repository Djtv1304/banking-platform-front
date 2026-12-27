import type { Message } from '@/shared/i18n/catalog'
import { etiquetaTipo, etiquetaEstado, formatearDia } from '@/features/tarjetas/lib/formato-consulta'
import { useTranslate, useLanguage } from '@/shared/i18n/use-translate'
import { CircleCheck, CreditCard } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/shared/ui'
import type { Cliente, Tarjeta } from '@/features/tarjetas/api/tarjetas.contract'
import { nombreCliente } from '@/features/tarjetas/lib/formulario'

interface SolicitudRegistradaProps {
  tarjeta: Tarjeta
  cliente: Cliente
  onNueva: () => void
}


export function SolicitudRegistrada({ tarjeta, cliente, onNueva }: SolicitudRegistradaProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const resumen = [
    { label: 'Número', valor: tarjeta.numeroEnmascarado },
    { label: 'Tipo', valor: etiquetaTipo(tarjeta.tipoTarjeta, idioma) },
    { label: 'Nombre impreso', valor: tarjeta.nombreTarjeta },
    { label: 'Estado', valor: etiquetaEstado(tarjeta.estadoActual, idioma) },
    { label: 'Fecha de solicitud', valor: formatearDia(tarjeta.fechaSolicitud, idioma) },
    { label: 'Cliente', valor: nombreCliente(cliente) },
  ]

  return (
    <section
      role="status"
      className="flex flex-col items-center gap-6 rounded-3xl border border-border bg-card p-6 py-10 text-center not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-10"
    >
      <span className="flex size-16 items-center justify-center rounded-full bg-primary/15 text-link">
        <CircleCheck className="size-8" />
      </span>
      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold text-heading">{t("Solicitud registrada")}</h2>
        <p className="max-w-md text-muted-foreground">
          {tarjeta.idSolicitudAprobacion
            ? t("Otro operador podrá resolverla desde Aprobaciones.")
            : t("El registro en Aprobaciones está pendiente. Puedes consultar su avance en Mis solicitudes.")}
        </p>
      </div>

      <dl className="grid w-full max-w-lg gap-px overflow-hidden rounded-2xl border border-border bg-border text-left sm:grid-cols-2">
        {resumen.map(({ label, valor }) => (
          <div key={label} className="flex flex-col gap-0.5 bg-field px-4 py-3">
            <dt className="text-xs text-muted-foreground">{t(label as Message)}</dt>
            <dd className="truncate font-medium text-heading">{valor}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild variant="outline"><Link to={tarjeta.idSolicitudAprobacion
          ? `/aprobaciones/${tarjeta.idSolicitudAprobacion}` : '/aprobaciones?bandeja=mias'}>
          {tarjeta.idSolicitudAprobacion ? t('Ver solicitud #{id}', { id: tarjeta.idSolicitudAprobacion }) : t("Ir a Mis solicitudes")}
        </Link></Button>
        <Button onClick={onNueva}><CreditCard />{t("Solicitar otra tarjeta")}</Button>
      </div>
    </section>
  )
}
