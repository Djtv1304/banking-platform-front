import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ComprobanteRetiro, DatosRetiro, PrevalidacionRetiro, Retiro } from '@/features/caja/api/retiro.contract'
import { ConfirmacionRetiro } from '@/features/caja/components/ConfirmacionRetiro'
import { FormularioRetiro } from '@/features/caja/components/FormularioRetiro'
import { BusquedaCuenta, PaginaVentanilla } from '@/features/caja/components/OperacionVentanilla'
import { ResultadoRetiro } from '@/features/caja/components/ResultadoRetiro'
import { CAJA_KEY } from '@/features/caja/hooks/useCaja'
import { nuevoRegistroUnico } from '@/features/caja/lib/efectivo'
import { armarPresentantes } from '@/features/caja/lib/retiro'
import { useAutorizadosCuenta, type Cuenta } from '@/features/cuenta'
import { Aviso, Cargando } from '@/shared/ui'

interface Revision {
  cuenta: Cuenta
  retiro: Retiro
  presentante: string
  previsto: PrevalidacionRetiro
}

/** Quién puede retirar sale de los autorizados vigentes; si no se pueden consultar, solo el titular */
function DatosDelRetiro({ idJornada, cuenta, alRevisar }: {
  idJornada: number
  cuenta: Cuenta
  alRevisar: (datos: DatosRetiro, presentante: string, previsto: PrevalidacionRetiro) => void
}) {
  const autorizados = useAutorizadosCuenta(cuenta.idCuenta)
  if (autorizados.isPending) return <Cargando texto="Consultando quién puede retirar…" />
  const presentantes = armarPresentantes(cuenta, autorizados.data ?? [])

  return (
    <>
      {autorizados.isError && <Aviso>No pudimos consultar los autorizados de la cuenta. Por ahora solo puede retirar el titular.</Aviso>}
      <FormularioRetiro
        idJornada={idJornada}
        idCuenta={cuenta.idCuenta}
        presentantes={presentantes}
        alRevisar={(datos, previsto) => {
          const nombre = presentantes.find(({ idCliente }) => idCliente === datos.idClientePresentante)?.nombre ?? ''
          alRevisar(datos, nombre, previsto)
        }}
      />
    </>
  )
}

function FlujoRetiro({ idJornada }: { idJornada: number }) {
  const cache = useQueryClient()
  const [busqueda, setBusqueda] = useState(0)
  const [revision, setRevision] = useState<Revision>()
  const [comprobante, setComprobante] = useState<ComprobanteRetiro>()

  function nuevoRetiro() {
    setComprobante(undefined)
    setRevision(undefined)
    setBusqueda((actual) => actual + 1)
  }

  function completar(resultado: ComprobanteRetiro) {
    setComprobante(resultado)
    void cache.invalidateQueries({ queryKey: CAJA_KEY })
    void cache.invalidateQueries({ queryKey: ['cuentas'] })
  }

  return (
    <>
      <div hidden={!!revision}>
        <BusquedaCuenta
          key={busqueda}
          id="retiro"
          titulo="Cuenta de origen"
          avisos={(cuenta) => cuenta.estado !== 'ACTIVA' && <Aviso tono="error">El estado de esta cuenta impide retiros.</Aviso>}
        >
          {(cuenta) => cuenta.estado === 'ACTIVA' && (
            <DatosDelRetiro
              key={cuenta.idCuenta}
              idJornada={idJornada}
              cuenta={cuenta}
              alRevisar={(datos, presentante, previsto) => setRevision({
                cuenta, presentante, previsto, retiro: { ...datos, registroUnico: nuevoRegistroUnico() },
              })}
            />
          )}
        </BusquedaCuenta>
      </div>
      {revision && !comprobante && (
        <ConfirmacionRetiro
          idJornada={idJornada}
          cuenta={revision.cuenta}
          retiro={revision.retiro}
          presentante={revision.presentante}
          previsto={revision.previsto}
          alEditar={() => setRevision(undefined)}
          alNuevo={nuevoRetiro}
          alCompletar={completar}
        />
      )}
      {revision && comprobante && (
        <ResultadoRetiro comprobante={comprobante} numeroCuenta={revision.cuenta.numeroCuenta} retiro={revision.retiro} alNuevo={nuevoRetiro} />
      )}
    </>
  )
}

export function RetiroPage() {
  return (
    <PaginaVentanilla titulo="Registrar retiro" sinJornada="Abre una jornada en Mi ventanilla para registrar retiros.">
      {(idJornada) => <FlujoRetiro idJornada={idJornada} />}
    </PaginaVentanilla>
  )
}
