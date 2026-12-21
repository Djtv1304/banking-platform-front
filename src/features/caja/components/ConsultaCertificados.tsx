import { useTranslate, useLanguage } from '@/shared/i18n/use-translate'
import type { ReactNode } from 'react'

import { mensajeErrorAporte, mensajeErrorRedencion } from '@/features/caja/api/caja.api'
import type { CertificadosVentanilla } from '@/features/caja/api/certificados.contract'
import { useCertificadosVentanilla } from '@/features/caja/hooks/useCaja'
import { Aviso, Button, Cargando } from '@/shared/ui'

/** E7-10 · Tope del aporte y redención por pagar antes de operar una cuenta de certificados */
export function ConsultaCertificados({ idCuenta, operacion, children }: {
  idCuenta: number
  operacion?: 'redencion'
  children: (certificados: CertificadosVentanilla) => ReactNode
}) {
  const t = useTranslate()
  const language = useLanguage()
  const certificados = useCertificadosVentanilla(idCuenta)
  if (certificados.isSuccess) return children(certificados.data)
  if (certificados.isPending) return <Cargando texto={t("Consultando los certificados…")} />
  const mensajeError = operacion === 'redencion' ? mensajeErrorRedencion(certificados.error, 'consultar los certificados de la cuenta', false, language) : mensajeErrorAporte(certificados.error, 'consultar los certificados de la cuenta', false, undefined, language)
  return (
    <Aviso tono="error">
      {mensajeError}
      <Button variant="outline" size="sm" className="w-fit" disabled={certificados.isFetching} onClick={() => void certificados.refetch()}>{t("Reintentar")}</Button>
    </Aviso>
  )
}
