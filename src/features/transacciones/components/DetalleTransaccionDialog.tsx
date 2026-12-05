import type { ReactNode } from 'react'

import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, InsigniaEstado } from '@/shared/ui'
import type { Transaccion } from '@/features/transacciones/api/transacciones.contract'
import { useTransaccion } from '@/features/transacciones/hooks/useTransacciones'
import { etiquetaTipo, formatearDinero, formatearFechaHora, mensajeError, tonoEstado } from '@/features/transacciones/lib/transacciones'

interface DetalleTransaccionDialogProps {
  idTransaccion: number | null
  nombreAgencia: (idAgencia: string) => string
  nombreCanal: (idCanal: number) => string
  /** Solo quien consulta cuentas tiene a dónde ir con el enlace */
  verCuenta: (idCuenta: number) => ReactNode
  onAbrir: (idTransaccion: number) => void
  onCerrar: () => void
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="text-base font-medium text-heading">{children}</dd>
    </div>
  )
}

/** TRX-02 · Lo que el backend sabe de una transacción, con enlace a su cuenta y a la transacción relacionada */
export function DetalleTransaccionDialog({ idTransaccion, nombreAgencia, nombreCanal, verCuenta, onAbrir, onCerrar }: DetalleTransaccionDialogProps) {
  const detalle = useTransaccion(idTransaccion)

  const contenido = (trx: Transaccion) => (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <Dato etiqueta="Monto">{formatearDinero(trx.monto)}</Dato>
      <Dato etiqueta="Estado">
        <InsigniaEstado tono={tonoEstado(trx.estado)}>{trx.estado ?? '—'}</InsigniaEstado>
      </Dato>
      <Dato etiqueta="Tipo">{etiquetaTipo(trx.tipoTransaccion)}</Dato>
      <Dato etiqueta="Operación">{trx.tipoOperacion ?? '—'}</Dato>
      <Dato etiqueta="Fecha y hora">{formatearFechaHora(trx.fechaHoraSistema)}</Dato>
      <Dato etiqueta="Comprobante">{trx.numeroComprobante ?? '—'}</Dato>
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
    </dl>
  )

  return (
    <Dialog open={idTransaccion !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">Transacción {idTransaccion}</DialogTitle>
          <DialogDescription className="sr-only">Detalle de la transacción</DialogDescription>
        </DialogHeader>
        {detalle.isPending && <Cargando texto="Cargando la transacción…" />}
        {detalle.isError && <Aviso tono="error">{mensajeError(detalle.error)}</Aviso>}
        {detalle.data && contenido(detalle.data)}
      </DialogContent>
    </Dialog>
  )
}
