import { useEffect, useRef } from 'react'

import { mensajeErrorAporte, mensajeErrorCaja, registrarAporte, registrarDeposito } from '@/features/caja/api/caja.api'
import type { ComprobanteDeposito, Deposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { CierreConfirmacion } from '@/features/caja/components/OperacionVentanilla'
import { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'
import { esDeCertificados } from '@/features/caja/lib/certificados'
import { formatearMonto } from '@/features/caja/lib/formato'
import type { Cuenta } from '@/features/cuenta'
import { Aviso } from '@/shared/ui'

interface Props {
  idJornada: number
  cuenta: Cuenta
  deposito: Deposito
  /** El aporte a certificados (E7-10) no tiene prevalidación */
  previsto?: PrevalidacionDeposito
  alEditar: () => void
  alNuevo: () => void
  alCompletar: (comprobante: ComprobanteDeposito) => void
}

export function ConfirmacionDeposito({ idJornada, cuenta, deposito, previsto, alEditar, alNuevo, alCompletar }: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])
  const aporte = esDeCertificados(cuenta)
  const operacion = aporte ? 'aporte' : 'depósito'
  const registrar = aporte ? registrarAporte : registrarDeposito
  const mensajeError = aporte ? mensajeErrorAporte : mensajeErrorCaja
  const activaCuenta = previsto?.activaCuenta ?? cuenta.estado === 'PendienteDeposito'
  const { envio, solicitud, envioIncierto } = useEnvioVentanilla(() => registrar(idJornada, deposito), alCompletar)
  const nombreDepositante = deposito.depositante.rol === 'Tercero'
    ? deposito.depositante.nombre
    : cuenta.nombreTitular || 'Titular de la cuenta'

  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="deposito-confirmacion">
      <h2 ref={titulo} tabIndex={-1} id="deposito-confirmacion" className="text-xl font-semibold text-heading">
        {solicitud ? `Solicitud de ${operacion}` : `Confirmar ${operacion}`}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Cuenta</dt>
          <dd className="font-semibold text-heading">{cuenta.numeroCuenta}</dd>
          {cuenta.nombreTitular && <dd className="text-sm text-muted-foreground">{cuenta.nombreTitular}</dd>}
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{aporte ? 'Quién entrega el efectivo' : 'Depositante'}</dt>
          <dd className="font-semibold text-heading">{nombreDepositante}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Monto del {operacion}</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto?.total ?? deposito.monto)}</dd>
        </div>
        {previsto && (
          <div>
            <dt className="text-sm text-muted-foreground">Comisión</dt>
            <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.comision)}</dd>
          </div>
        )}
      </dl>
      {activaCuenta && !solicitud && <Aviso>Este {operacion} activa la cuenta.</Aviso>}
      {previsto?.requiereAutorizacion && !solicitud && <Aviso>El monto requiere aprobación de un supervisor.</Aviso>}
      <CierreConfirmacion
        operacion={operacion}
        solicitud={solicitud}
        envioIncierto={envioIncierto}
        pendiente={envio.isPending}
        error={envio.isError ? mensajeError(
          envio.error,
          solicitud ? 'consultar la aprobación' : `registrar el ${operacion}`,
          solicitud ? 'No pudimos consultar el resultado de la solicitud. Inténtalo de nuevo.'
            : `No pudimos confirmar el resultado. Reintenta este envío para recuperar el ${operacion} sin duplicarlo.`,
        ) : null}
        alEditar={alEditar}
        alNuevo={alNuevo}
        alConfirmar={() => envio.mutate()}
      />
    </section>
  )
}
