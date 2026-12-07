import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { consultarSolicitudMonetaria, mensajeErrorCaja, operacionSinConfirmar, registrarDeposito } from '@/features/caja/api/caja.api'
import type { ComprobanteDeposito, Deposito, PrevalidacionDeposito, SolicitudMonetaria } from '@/features/caja/api/deposito.contract'
import { formatearMonto } from '@/features/caja/lib/formato'
import type { Cuenta } from '@/features/cuenta'
import { Aviso, Button } from '@/shared/ui'

interface Props {
  idJornada: number
  cuenta: Cuenta
  deposito: Deposito
  previsto: PrevalidacionDeposito
  alEditar: () => void
  alNuevo: () => void
  alCompletar: (comprobante: ComprobanteDeposito) => void
}

const ESTADOS_FINALES = new Set<SolicitudMonetaria['estado']>(['Rechazada', 'Cancelada', 'Fallida'])

export function ConfirmacionDeposito({ idJornada, cuenta, deposito, previsto, alEditar, alNuevo, alCompletar }: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])
  const [solicitud, setSolicitud] = useState<SolicitudMonetaria>()
  const [envioIncierto, setEnvioIncierto] = useState(false)
  const envio = useMutation({
    mutationFn: async () => {
      if (solicitud) {
        const actual = await consultarSolicitudMonetaria(solicitud.idSolicitud)
        if (actual.estado !== 'Ejecutada') return { tipo: 'solicitud' as const, solicitud: actual }
      }
      return registrarDeposito(idJornada, deposito)
    },
    onSuccess: (resultado) => {
      if (resultado.tipo === 'comprobante') alCompletar(resultado.comprobante)
      else setSolicitud(resultado.solicitud)
    },
    onError: (error) => {
      if (!solicitud && operacionSinConfirmar(error)) setEnvioIncierto(true)
    },
  })
  const finalizada = solicitud && ESTADOS_FINALES.has(solicitud.estado)
  const nombreDepositante = deposito.depositante.rol === 'Tercero'
    ? deposito.depositante.nombre
    : cuenta.nombreTitular || 'Titular de la cuenta'

  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="deposito-confirmacion">
      <h2 ref={titulo} tabIndex={-1} id="deposito-confirmacion" className="text-xl font-semibold text-heading">
        {solicitud ? 'Solicitud de depósito' : 'Confirmar depósito'}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Cuenta</dt>
          <dd className="font-semibold text-heading">{cuenta.numeroCuenta}</dd>
          {cuenta.nombreTitular && <dd className="text-sm text-muted-foreground">{cuenta.nombreTitular}</dd>}
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Depositante</dt>
          <dd className="font-semibold text-heading">{nombreDepositante}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Monto del depósito</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.total)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Comisión</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.comision)}</dd>
        </div>
      </dl>
      {previsto.activaCuenta && !solicitud && <Aviso>Este depósito activa la cuenta.</Aviso>}
      {previsto.requiereAutorizacion && !solicitud && <Aviso>El monto requiere aprobación de un supervisor.</Aviso>}
      {solicitud && (
        <Aviso tono={finalizada ? 'error' : 'info'}>
          Solicitud #{solicitud.idSolicitud} · {solicitud.estado}
          {!finalizada && <span>Consulta la aprobación para recuperar el comprobante cuando se ejecute el depósito.</span>}
          {solicitud.comentario && <span>{solicitud.comentario}</span>}
        </Aviso>
      )}
      {envio.isError && (
        <Aviso tono="error">
          {mensajeErrorCaja(
            envio.error,
            solicitud ? 'consultar la aprobación' : 'registrar el depósito',
            solicitud ? 'No pudimos consultar el resultado de la solicitud. Inténtalo de nuevo.'
              : 'No pudimos confirmar el resultado. Reintenta este envío para recuperar el depósito sin duplicarlo.',
          )}
        </Aviso>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {!solicitud && !envioIncierto && <Button variant="outline" disabled={envio.isPending} onClick={alEditar}>Volver a editar</Button>}
        {finalizada ? (
          <Button onClick={alNuevo}>Nuevo depósito</Button>
        ) : (
          <Button disabled={envio.isPending} onClick={() => envio.mutate()}>
            {envio.isPending ? 'Procesando…' : solicitud ? 'Consultar aprobación' : envioIncierto ? 'Reintentar envío' : 'Confirmar depósito'}
          </Button>
        )}
      </div>
    </section>
  )
}
