import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ComprobanteRetiro, DatosRetiro, PrevalidacionRetiro, Retiro } from '@/features/caja/api/retiro.contract'
import { ConfirmacionRetiro } from '@/features/caja/components/ConfirmacionRetiro'
import { FormularioRetiro } from '@/features/caja/components/FormularioRetiro'
import { BusquedaCuenta, PaginaVentanilla } from '@/features/caja/components/OperacionVentanilla'
import { ConPresentantes } from '@/features/caja/components/PresentantesCuenta'
import { ResultadoRetiro } from '@/features/caja/components/ResultadoRetiro'
import { CAJA_KEY } from '@/features/caja/hooks/useCaja'
import { esDeCertificados } from '@/features/caja/lib/certificados'
import { nuevoRegistroUnico } from '@/features/caja/lib/efectivo'
import type { Cuenta } from '@/features/cuenta'
import { Aviso } from '@/shared/ui'

interface Revision {
  cuenta: Cuenta
  retiro: Retiro
  presentante: string
  previsto?: PrevalidacionRetiro
}

interface DatosDelRetiroProps {
  idJornada: number
  cuenta: Cuenta
  alRevisar: (datos: DatosRetiro, presentante: string, previsto?: PrevalidacionRetiro) => void
}

/** Quién puede retirar sale de los autorizados vigentes; si no se pueden consultar, solo el titular */
function DatosDelRetiro({ idJornada, cuenta, alRevisar }: DatosDelRetiroProps) {
  return (
    <ConPresentantes cuenta={cuenta} sinAutorizados="No pudimos consultar los autorizados de la cuenta. Por ahora solo puede retirar el titular.">
      {(presentantes) => (
        <FormularioRetiro
          idJornada={idJornada}
          idCuenta={cuenta.idCuenta}
          presentantes={presentantes}
          alRevisar={(datos, previsto) => {
            const nombre = presentantes.find(({ idCliente }) => idCliente === datos.idClientePresentante)?.nombre ?? ''
            alRevisar(datos, nombre, previsto)
          }}
        />
      )}
    </ConPresentantes>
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

  function editar() {
    setRevision(undefined)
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
          avisos={(cuenta) => esDeCertificados(cuenta)
            ? <Aviso>El pago de redenciones en ventanilla no está habilitado por ahora.</Aviso>
            : cuenta.estado !== 'ACTIVA' && <Aviso tono="error">El estado de esta cuenta impide retiros.</Aviso>}
        >
          {(cuenta) => {
            // CAJ11 no prevalida FUNCION_CAJA_PAGO_REDENCION. Un saldo por pagar no habilita la operación.
            if (esDeCertificados(cuenta) || cuenta.estado !== 'ACTIVA') return null
            return (
              <DatosDelRetiro
                key={cuenta.idCuenta}
                idJornada={idJornada}
                cuenta={cuenta}
                alRevisar={(datos, presentante, previsto) => setRevision({
                  cuenta, presentante, previsto, retiro: { ...datos, registroUnico: nuevoRegistroUnico() },
                })}
              />
            )
          }}
        </BusquedaCuenta>
      </div>
      {revision && !comprobante && (
        <ConfirmacionRetiro
          idJornada={idJornada}
          cuenta={revision.cuenta}
          retiro={revision.retiro}
          presentante={revision.presentante}
          previsto={revision.previsto}
          alEditar={editar}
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
