import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useTranslate } from '@/shared/i18n/use-translate'

/** Lleva a la bandeja central, donde se sigue cualquier solicitud propia */
export function EnlaceMisSolicitudes() {
  const t = useTranslate()
  return <Link to="/aprobaciones?bandeja=mias" className="font-semibold text-link underline-offset-4 hover:underline">{t('Ir a Mis solicitudes')}</Link>
}

/** Confirma el envío de una solicitud; su estado se consulta solo en Aprobaciones */
export function SolicitudEnviada({ id, children }: { id: number; children?: ReactNode }) {
  const t = useTranslate()
  return <div role="status" className="w-full rounded-2xl border border-primary/40 bg-primary/10 px-5 py-4 text-sm text-foreground">
    {children ?? t('Solicitud #{id} enviada a aprobación.', { id })}{' '}
    {t('Puedes consultarla en Aprobaciones, en «Mis solicitudes».')}{' '}<EnlaceMisSolicitudes />
  </div>
}
