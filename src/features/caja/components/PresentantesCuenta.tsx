import type { ReactNode } from 'react'

import { armarPresentantes, type Presentante } from '@/features/caja/lib/retiro'
import { useAutorizadosCuenta, type Cuenta } from '@/features/cuenta'
import { Aviso, Cargando } from '@/shared/ui'

interface ConPresentantesProps {
  cuenta: Cuenta
  /** Qué pasa si no se pueden consultar los autorizados; la operación sigue sin ellos */
  sinAutorizados: string
  children: (presentantes: Presentante[]) => ReactNode
}

/** El titular y los autorizados vigentes de la cuenta (E6-01); si no se pueden consultar, solo el titular */
export function ConPresentantes({ cuenta, sinAutorizados, children }: ConPresentantesProps) {
  const autorizados = useAutorizadosCuenta(cuenta.idCuenta)
  if (autorizados.isPending) return <Cargando texto="Consultando los autorizados de la cuenta…" />
  return (
    <>
      {autorizados.isError && <Aviso>{sinAutorizados}</Aviso>}
      {children(armarPresentantes(cuenta, autorizados.data ?? []))}
    </>
  )
}

/** Opciones de un selector de persona: el titular primero y después los autorizados */
export function OpcionesPresentantes({ presentantes }: Readonly<{ presentantes: readonly Presentante[] }>) {
  return presentantes.map(({ idCliente, nombre }, indice) => (
    <option key={idCliente} value={idCliente}>{indice === 0 ? `${nombre} · Titular` : `${nombre} · Autorizado`}</option>
  ))
}
