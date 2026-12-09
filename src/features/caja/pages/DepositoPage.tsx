import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ComprobanteDeposito, Deposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { ConfirmacionDeposito } from '@/features/caja/components/ConfirmacionDeposito'
import { FormularioDeposito } from '@/features/caja/components/FormularioDeposito'
import { BusquedaCuenta, PaginaVentanilla } from '@/features/caja/components/OperacionVentanilla'
import { ResultadoDeposito } from '@/features/caja/components/ResultadoDeposito'
import { CAJA_KEY } from '@/features/caja/hooks/useCaja'
import { nuevoRegistroUnico } from '@/features/caja/lib/efectivo'
import type { Cuenta } from '@/features/cuenta'
import { Aviso } from '@/shared/ui'

interface Revision {
  cuenta: Cuenta
  deposito: Deposito
  previsto: PrevalidacionDeposito
}

const noAdmiteDepositos = (cuenta: Cuenta) => cuenta.estado === 'CERRADA' || cuenta.estado === 'Anulada'

function FlujoDeposito({ idJornada }: { idJornada: number }) {
  const cache = useQueryClient()
  const [busqueda, setBusqueda] = useState(0)
  const [revision, setRevision] = useState<Revision>()
  const [comprobante, setComprobante] = useState<ComprobanteDeposito>()

  function nuevoDeposito() {
    setComprobante(undefined)
    setRevision(undefined)
    setBusqueda((actual) => actual + 1)
  }

  function completar(resultado: ComprobanteDeposito) {
    setComprobante(resultado)
    void cache.invalidateQueries({ queryKey: CAJA_KEY })
    void cache.invalidateQueries({ queryKey: ['cuentas'] })
  }

  return (
    <>
      <div hidden={!!revision}>
        <BusquedaCuenta
          key={busqueda}
          id="deposito"
          titulo="Cuenta de destino"
          avisos={(cuenta) => (
            <>
              {cuenta.estado === 'PendienteDeposito' && <Aviso>El depósito activará la cuenta si alcanza el mínimo de apertura.</Aviso>}
              {noAdmiteDepositos(cuenta) && <Aviso tono="error">El estado de esta cuenta impide recibir depósitos.</Aviso>}
            </>
          )}
        >
          {(cuenta) => !noAdmiteDepositos(cuenta) && (
            <FormularioDeposito
              key={cuenta.idCuenta}
              idJornada={idJornada}
              cuenta={cuenta}
              alRevisar={(datos, previsto) => setRevision({ cuenta, deposito: { ...datos, registroUnico: nuevoRegistroUnico() }, previsto })}
            />
          )}
        </BusquedaCuenta>
      </div>
      {revision && !comprobante && (
        <ConfirmacionDeposito
          idJornada={idJornada}
          cuenta={revision.cuenta}
          deposito={revision.deposito}
          previsto={revision.previsto}
          alEditar={() => setRevision(undefined)}
          alNuevo={nuevoDeposito}
          alCompletar={completar}
        />
      )}
      {revision && comprobante && (
        <ResultadoDeposito comprobante={comprobante} numeroCuenta={revision.cuenta.numeroCuenta} datos={revision.deposito} alNuevo={nuevoDeposito} />
      )}
    </>
  )
}

export function DepositoPage() {
  return (
    <PaginaVentanilla titulo="Registrar depósito" sinJornada="Abre una jornada en Mi ventanilla para registrar depósitos.">
      {(idJornada) => <FlujoDeposito idJornada={idJornada} />}
    </PaginaVentanilla>
  )
}
