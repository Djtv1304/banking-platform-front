import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ComprobanteDeposito, DatosDeposito, Deposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { ConfirmacionDeposito } from '@/features/caja/components/ConfirmacionDeposito'
import { ConsultaCertificados } from '@/features/caja/components/ConsultaCertificados'
import { FormularioDeposito } from '@/features/caja/components/FormularioDeposito'
import { BusquedaCuenta, PaginaVentanilla } from '@/features/caja/components/OperacionVentanilla'
import { ResultadoDeposito } from '@/features/caja/components/ResultadoDeposito'
import { CAJA_KEY, CERTIFICADOS_KEY } from '@/features/caja/hooks/useCaja'
import { esDeCertificados, impedimentoAporte, limitesAporte } from '@/features/caja/lib/certificados'
import { nuevoRegistroUnico } from '@/features/caja/lib/efectivo'
import type { Cuenta } from '@/features/cuenta'
import { formatearMonto } from '@/features/caja/lib/formato'
import { Aviso } from '@/shared/ui'

interface Revision {
  cuenta: Cuenta
  deposito: Deposito
  quien: string
  previsto: PrevalidacionDeposito
}

const noAdmiteDepositos = (cuenta: Cuenta) => esDeCertificados(cuenta)
  ? cuenta.estado !== 'ACTIVA' && cuenta.estado !== 'PendienteDeposito'
  : cuenta.estado === 'CERRADA' || cuenta.estado === 'Anulada'

/** E7-10 · El aporte no pasa del tope individual y el primero cubre el mínimo */
function DatosDelAporte({ idJornada, cuenta, alRevisar }: {
  idJornada: number
  cuenta: Cuenta
  alRevisar: (datos: DatosDeposito, previsto: PrevalidacionDeposito, quien: string) => void
}) {
  return (
    <ConsultaCertificados idCuenta={cuenta.idCuenta}>
      {(certificados) => {
        const impedimento = impedimentoAporte(certificados)
        if (impedimento) return <Aviso tono="error">{impedimento}</Aviso>
        const limites = limitesAporte(certificados)
        return (
          <>
            <dl className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 sm:p-6">
              <div>
                <dt className="text-sm text-muted-foreground">Puede aportar hasta</dt>
                <dd className="text-lg font-semibold text-heading tabular-nums">{formatearMonto(limites.maximo)}</dd>
              </div>
              {limites.minimo !== null && (
                <div>
                  <dt className="text-sm text-muted-foreground">Mínimo del primer aporte</dt>
                  <dd className="text-lg font-semibold text-heading tabular-nums">{formatearMonto(limites.minimo)}</dd>
                </div>
              )}
            </dl>
            <FormularioDeposito idJornada={idJornada} cuenta={cuenta} aporte={limites} alRevisar={alRevisar} />
          </>
        )
      }}
    </ConsultaCertificados>
  )
}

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

  function revisar(cuenta: Cuenta, datos: DatosDeposito, previsto: PrevalidacionDeposito, quien: string) {
    setRevision({ cuenta, deposito: { ...datos, registroUnico: nuevoRegistroUnico() }, quien, previsto })
  }

  function editar() {
    setRevision(undefined)
    void cache.invalidateQueries({ queryKey: CERTIFICADOS_KEY })
  }

  function completar(resultado: ComprobanteDeposito, enviado: Deposito) {
    setRevision((actual) => actual && { ...actual, deposito: enviado })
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
              {cuenta.estado === 'PendienteDeposito' && !esDeCertificados(cuenta) && <Aviso>El depósito activará la cuenta si alcanza el mínimo de apertura.</Aviso>}
              {noAdmiteDepositos(cuenta) && <Aviso tono="error">El estado de esta cuenta impide recibir {esDeCertificados(cuenta) ? 'aportes' : 'depósitos'}.</Aviso>}
            </>
          )}
        >
          {(cuenta) => !noAdmiteDepositos(cuenta) && (esDeCertificados(cuenta) ? (
            <DatosDelAporte key={cuenta.idCuenta} idJornada={idJornada} cuenta={cuenta} alRevisar={(datos, previsto, quien) => revisar(cuenta, datos, previsto, quien)} />
          ) : (
            <FormularioDeposito
              key={cuenta.idCuenta}
              idJornada={idJornada}
              cuenta={cuenta}
              alRevisar={(datos, previsto, quien) => revisar(cuenta, datos, previsto, quien)}
            />
          ))}
        </BusquedaCuenta>
      </div>
      {revision && !comprobante && (
        <ConfirmacionDeposito
          idJornada={idJornada}
          cuenta={revision.cuenta}
          deposito={revision.deposito}
          quien={revision.quien}
          previsto={revision.previsto}
          alEditar={editar}
          alNuevo={nuevoDeposito}
          alCompletar={completar}
        />
      )}
      {revision && comprobante && (
        <ResultadoDeposito
          comprobante={comprobante}
          numeroCuenta={revision.cuenta.numeroCuenta}
          datos={revision.deposito}
          aporte={esDeCertificados(revision.cuenta)}
          alNuevo={nuevoDeposito}
        />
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
