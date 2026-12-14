import { useState, type ReactNode } from 'react'

import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, InsigniaEstado } from '@/shared/ui'
import { PestanaHistorial } from '@/features/auditoria'
import type { TransaccionDetalle } from '@/features/transacciones/api/transacciones.contract'
import type { ResultadoReverso } from '@/features/transacciones/api/transacciones.api'
import { ReversoTransaccion } from '@/features/transacciones/components/ReversoTransaccion'
import { Dato, SeccionesDetalle, type SeccionesDetalleProps } from '@/features/transacciones/components/SeccionesDetalle'
import { useTransaccion } from '@/features/transacciones/hooks/useTransacciones'
import { admiteReverso, etiquetaTipo, formatearDinero, formatearFechaHora, mensajeError, resumenImpresiones, tonoEstado } from '@/features/transacciones/lib/transacciones'

interface DetalleTransaccionDialogProps extends Pick<SeccionesDetalleProps, 'verAsiento' | 'verAprobacion'> {
  idTransaccion: number | null
  nombreAgencia: (idAgencia: string) => string
  nombreCanal: (idCanal: number) => string
  /** Solo quien consulta cuentas tiene a dónde ir con el enlace */
  verCuenta: (idCuenta: number) => ReactNode
  /** TRX-03 es solo del SUPERVISOR */
  puedeReversar: boolean
  onAbrir: (idTransaccion: number) => void
  onCerrar: () => void
}

/** TRX-02 · Lo que el backend sabe de una transacción, con enlace a su cuenta, a la transacción relacionada y a lo que generó */
export function DetalleTransaccionDialog({ idTransaccion, nombreAgencia, nombreCanal, verCuenta, verAsiento, verAprobacion, puedeReversar, onAbrir, onCerrar }: DetalleTransaccionDialogProps) {
  const detalle = useTransaccion(idTransaccion)
  // Tras reversar se abre el espejo; el aviso se queda hasta cerrar el diálogo
  const [aviso, setAviso] = useState<{ idTransaccion: number; texto: string } | null>(null)

  const alReversar = (original: number, resultado: ResultadoReverso) => {
    if (resultado.tipo === 'solicitado') {
      setAviso({ idTransaccion: original, texto: `Reverso solicitado (solicitud ${resultado.idSolicitud}). Otra persona debe aprobarlo.` })
      return
    }
    setAviso({ idTransaccion: original, texto: `Transacción ${original} reversada.` })
    if (resultado.espejo) onAbrir(resultado.espejo.idTransaccion)
  }

  const cerrar = () => {
    setAviso(null)
    onCerrar()
  }

  const solicitada = aviso !== null && aviso.idTransaccion === idTransaccion

  const contenido = (trx: TransaccionDetalle) => {
    // En ventanilla el comprobante se imprime: ahí también importa saber que nunca se imprimió
    const impresiones = trx.impresiones && (trx.impresiones.total > 0 || trx.idJornadaCaja != null) ? resumenImpresiones(trx.impresiones) : null
    return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <Dato etiqueta="Monto">{formatearDinero(trx.monto)}</Dato>
      <Dato etiqueta="Estado">
        <InsigniaEstado tono={tonoEstado(trx.estado)}>{trx.estado ?? '—'}</InsigniaEstado>
      </Dato>
      <Dato etiqueta="Tipo">{etiquetaTipo(trx.tipoTransaccion)}</Dato>
      <Dato etiqueta="Operación">{trx.tipoOperacion ?? '—'}</Dato>
      <Dato etiqueta="Fecha y hora">{formatearFechaHora(trx.fechaHoraSistema)}</Dato>
      <Dato etiqueta="Comprobante">{trx.numeroComprobante ?? '—'}</Dato>
      {impresiones && <Dato etiqueta="Impresiones del comprobante">{impresiones}</Dato>}
      <Dato etiqueta="Agencia">{trx.idAgencia ? nombreAgencia(trx.idAgencia) : '—'}</Dato>
      <Dato etiqueta="Canal">{trx.idCanal == null ? '—' : nombreCanal(trx.idCanal)}</Dato>
      <Dato etiqueta="Cuenta">{trx.idCuenta == null ? '—' : verCuenta(trx.idCuenta)}</Dato>
      {trx.idCuentaDestino != null && <Dato etiqueta="Cuenta destino">{verCuenta(trx.idCuentaDestino)}</Dato>}
      {trx.idJornadaCaja != null && <Dato etiqueta="Jornada de caja">{trx.idJornadaCaja}</Dato>}
      {trx.codigoRespuesta && <Dato etiqueta="Código de respuesta">{trx.codigoRespuesta}</Dato>}
      {trx.registroUnico && <Dato etiqueta="Registro único">{trx.registroUnico}</Dato>}
      {trx.idTransaccionRelacionada != null && (
        <Dato etiqueta={trx.tipoOperacion === 'Reverso' ? 'Reversa a' : 'Relacionada con'}>
          <Button variant="link" className="h-auto p-0 text-base" onClick={() => onAbrir(trx.idTransaccionRelacionada as number)}>
            Transacción {trx.idTransaccionRelacionada}
          </Button>
        </Dato>
      )}
      {trx.motivoReverso && <Dato etiqueta="Motivo del reverso">{trx.motivoReverso}</Dato>}
    </dl>
    )
  }

  const trx = detalle.data

  return (
    <Dialog open={idTransaccion !== null} onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">Transacción {idTransaccion}</DialogTitle>
          <DialogDescription className="sr-only">Detalle de la transacción</DialogDescription>
        </DialogHeader>
        {detalle.isPending && <Cargando texto="Cargando la transacción…" />}
        {detalle.isError && <Aviso tono="error">{mensajeError(detalle.error)}</Aviso>}
        {aviso && <Aviso tono="info">{aviso.texto}</Aviso>}
        {trx && contenido(trx)}
        {trx && <SeccionesDetalle trx={trx} verCuenta={verCuenta} verAsiento={verAsiento} verAprobacion={verAprobacion} onAbrir={onAbrir} />}
        {trx && <PestanaHistorial key={`historial-${trx.idTransaccion}`} tipo="Transacciones.Transaccion" id={trx.idTransaccion} />}
        {trx && puedeReversar && !solicitada && admiteReverso(trx) && (
          <ReversoTransaccion key={trx.idTransaccion} idTransaccion={trx.idTransaccion} onReversada={(espejo) => alReversar(trx.idTransaccion, espejo)} />
        )}
      </DialogContent>
    </Dialog>
  )
}
