import type { ReactNode } from 'react'

import { mensajeErrorAporte } from '@/features/caja/api/caja.api'
import type { CertificadosVentanilla } from '@/features/caja/api/certificados.contract'
import { useCertificadosVentanilla } from '@/features/caja/hooks/useCaja'
import { Aviso, Button, Cargando } from '@/shared/ui'

/** E7-10 · Tope del aporte y redención por pagar antes de operar una cuenta de certificados */
export function ConsultaCertificados({ idCuenta, children }: {
  idCuenta: number
  children: (certificados: CertificadosVentanilla) => ReactNode
}) {
  const certificados = useCertificadosVentanilla(idCuenta)
  if (certificados.isSuccess) return children(certificados.data)
  if (certificados.isPending) return <Cargando texto="Consultando los certificados…" />
  return (
    <Aviso tono="error">
      {mensajeErrorAporte(certificados.error, 'consultar los certificados de la cuenta')}
      <Button variant="outline" size="sm" className="w-fit" disabled={certificados.isFetching} onClick={() => void certificados.refetch()}>Reintentar</Button>
    </Aviso>
  )
}
