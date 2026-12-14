import { useEffect, useRef } from 'react'

import { mensajeErrorRedencion, mensajeErrorRetiro, registrarRetiro } from '@/features/caja/api/caja.api'
import type { ComprobanteRetiro, PrevalidacionRetiro, Retiro } from '@/features/caja/api/retiro.contract'
import { CierreConfirmacion } from '@/features/caja/components/OperacionVentanilla'
import { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'
import { formatearMonto } from '@/features/caja/lib/formato'
import type { Cuenta } from '@/features/cuenta'
import { Aviso } from '@/shared/ui'

interface Props {
  idJornada: number
  cuenta: Cuenta
  retiro: Retiro
  presentante: string
  /** El pago de una redención (E7-10) no tiene prevalidación */
  previsto?: PrevalidacionRetiro
  alEditar: () => void
  alNuevo: () => void
  alCompletar: (comprobante: ComprobanteRetiro) => void
}

export function ConfirmacionRetiro({ idJornada, cuenta, retiro, presentante, previsto, alEditar, alNuevo, alCompletar }: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])
  const redencion = retiro.idRedencion !== undefined
  const operacion = redencion ? 'pago de redención' : 'retiro'
  const mensajeError = redencion ? mensajeErrorRedencion : mensajeErrorRetiro
  const { envio, solicitud, envioIncierto } = useEnvioVentanilla(() => registrarRetiro(idJornada, retiro), alCompletar)

  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="retiro-confirmacion">
      <h2 ref={titulo} tabIndex={-1} id="retiro-confirmacion" className="text-xl font-semibold text-heading">
        {solicitud ? `Solicitud de ${operacion}` : `Confirmar ${operacion}`}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Cuenta</dt>
          <dd className="font-semibold text-heading">{cuenta.numeroCuenta}</dd>
          {cuenta.nombreTitular && <dd className="text-sm text-muted-foreground">{cuenta.nombreTitular}</dd>}
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{redencion ? 'Quién cobra' : 'Quién retira'}</dt>
          <dd className="font-semibold text-heading">{presentante}</dd>
          <dd className="text-sm text-muted-foreground">{retiro.tipoDocumentoVerificado} {retiro.numeroDocumentoVerificado}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Monto a entregar</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto?.monto ?? retiro.monto)}</dd>
        </div>
        {previsto && (
          <>
            <div>
              <dt className="text-sm text-muted-foreground">Comisión</dt>
              <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.comision)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Total que se debita</dt>
              <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.total)}</dd>
            </div>
          </>
        )}
        {typeof previsto?.saldoDisponible === 'number' && (
          <div>
            <dt className="text-sm text-muted-foreground">Disponible actual</dt>
            <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.saldoDisponible)}</dd>
          </div>
        )}
      </dl>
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
