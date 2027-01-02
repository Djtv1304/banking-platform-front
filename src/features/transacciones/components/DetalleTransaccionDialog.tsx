import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { useState, type ReactNode } from 'react'

import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, InsigniaEstado } from '@/shared/ui'
import { PestanaHistorial } from '@/features/auditoria'
import { efectivoDeTransaccion, SolicitudReverso } from '@/features/caja'
import { TIPO_PAGO_CREDITO, type Transaccion, type TransaccionDetalle } from '@/features/transacciones/api/transacciones.contract'
import { ReversoTransaccion } from '@/features/transacciones/components/ReversoTransaccion'
import { Dato, SeccionesDetalle, type SeccionesDetalleProps } from '@/features/transacciones/components/SeccionesDetalle'
import { useTransaccion } from '@/features/transacciones/hooks/useTransacciones'
import { admiteReverso, etiquetaCodigo, etiquetaTipo, formatearDinero, formatearFecha, formatearFechaHora, mensajeError, resumenImpresiones, tonoEstado } from '@/features/transacciones/lib/transacciones'

interface DetalleTransaccionDialogProps extends Pick<SeccionesDetalleProps, 'verAsiento' | 'verAprobacion'> {
  idTransaccion: number | null
  nombreAgencia: (idAgencia: string) => string
  nombreCanal: (idCanal: number) => string
  /** Solo quien consulta cuentas tiene a dónde ir con el enlace */
  verCuenta: (idCuenta: number) => ReactNode
  /** El reverso inmediato del pago de crédito es del SUPERVISOR */
  puedeReversar: boolean
  /** E7-08 · CAJERO o SUPERVISOR con `trx-reversar` piden el de ventanilla para aprobación */
  puedeSolicitarReverso: boolean
  onAbrir: (idTransaccion: number) => void
  onCerrar: () => void
}

/** TRX-02 · Lo que el backend sabe de una transacción, con enlace a su cuenta, a la transacción relacionada y a lo que generó */
export function DetalleTransaccionDialog({ idTransaccion, nombreAgencia, nombreCanal, verCuenta, verAsiento, verAprobacion, puedeReversar, puedeSolicitarReverso, onAbrir, onCerrar }: DetalleTransaccionDialogProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const detalle = useTransaccion(idTransaccion)
  // Tras reversar se abre el espejo; el aviso se queda hasta cerrar el diálogo
  const [aviso, setAviso] = useState<number | null>(null)

  const alReversar = (original: number, espejo: Transaccion | null) => {
    setAviso(original)
    if (espejo) onAbrir(espejo.idTransaccion)
  }

  const cerrar = () => {
    setAviso(null)
    onCerrar()
  }

  const contenido = (trx: TransaccionDetalle) => {
    // En ventanilla el comprobante se imprime: ahí también importa saber que nunca se imprimió
    const impresiones = trx.impresiones && (trx.impresiones.total > 0 || trx.idJornadaCaja != null) ? resumenImpresiones(trx.impresiones, idioma) : null
    return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <Dato etiqueta={t('Monto')}>{formatearDinero(trx.monto, idioma)}</Dato>
      <Dato etiqueta={t('Estado')}>
        <InsigniaEstado tono={tonoEstado(trx.estado)}>{etiquetaCodigo(trx.estado, idioma)}</InsigniaEstado>
      </Dato>
      <Dato etiqueta={t('Tipo')}>{etiquetaTipo(trx.tipoTransaccion, idioma)}</Dato>
      <Dato etiqueta={t('Operación')}>{etiquetaCodigo(trx.tipoOperacion, idioma)}</Dato>
      <Dato etiqueta={t('Fecha y hora')}>{formatearFechaHora(trx.fechaHoraSistema, idioma)}</Dato>
      <Dato etiqueta={t('Comprobante')}>{trx.numeroComprobante ?? '—'}</Dato>
      {impresiones && <Dato etiqueta={t('Impresiones del comprobante')}>{impresiones}</Dato>}
      <Dato etiqueta={t('Agencia')}>{trx.idAgencia ? nombreAgencia(trx.idAgencia) : '—'}</Dato>
      <Dato etiqueta={t('Canal')}>{trx.idCanal == null ? '—' : nombreCanal(trx.idCanal)}</Dato>
      <Dato etiqueta={t('Cuenta')}>{trx.idCuenta == null ? '—' : verCuenta(trx.idCuenta)}</Dato>
      {trx.idCuentaDestino != null && <Dato etiqueta={t('Cuenta destino')}>{verCuenta(trx.idCuentaDestino)}</Dato>}
      {trx.idJornadaCaja != null && <Dato etiqueta={t('Jornada de caja')}>{trx.idJornadaCaja}</Dato>}
      {trx.codigoRespuesta && <Dato etiqueta={t('Código de respuesta')}>{trx.codigoRespuesta}</Dato>}
      {trx.registroUnico && <Dato etiqueta={t('Registro único')}>{trx.registroUnico}</Dato>}
      {trx.idTransaccionRelacionada != null && (
        <Dato etiqueta={trx.tipoOperacion === 'Reverso' ? t('Reversa a') : t('Relacionada con')}>
          <Button variant="link" className="h-auto p-0 text-base" onClick={() => onAbrir(trx.idTransaccionRelacionada as number)}>
            {t('Transacción')} {trx.idTransaccionRelacionada}
          </Button>
        </Dato>
      )}
      {trx.motivoReverso && <Dato etiqueta={t('Motivo del reverso')}>{trx.motivoReverso}</Dato>}
      {trx.fechaValor && <Dato etiqueta={t('Fecha valor')}>{formatearFecha(trx.fechaValor, idioma)}</Dato>}
    </dl>
    )
  }

  const trx = detalle.data

  return (
    <Dialog open={idTransaccion !== null} onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Transacción')} {idTransaccion}</DialogTitle>
          <DialogDescription className="sr-only">{t('Detalle de la transacción')}</DialogDescription>
        </DialogHeader>
        {detalle.isPending && <Cargando texto={t('Cargando la transacción…')} />}
        {detalle.isError && <ErrorApi error={detalle.error} mensaje={mensajeError(detalle.error, 'consultar', idioma)} />}
        {aviso !== null && <Aviso tono="info">{t('Transacción {id} reversada.', { id: aviso })}</Aviso>}
        {trx && contenido(trx)}
        {trx && <SeccionesDetalle trx={trx} verCuenta={verCuenta} verAsiento={verAsiento} verAprobacion={verAprobacion} onAbrir={onAbrir} />}
        {trx && <PestanaHistorial key={`historial-${trx.idTransaccion}`} tipo="Transacciones.Transaccion" id={trx.idTransaccion} />}
        {trx && admiteReverso(trx) && (
          <AccionesReverso
            trx={trx}
            puedeReversar={puedeReversar}
            puedeSolicitarReverso={puedeSolicitarReverso}
            onReversada={(espejo) => alReversar(trx.idTransaccion, espejo)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * El pago de crédito lo reversa el supervisor al instante (E9-09). Las operaciones de ventanilla se piden para
 * aprobación con el desglose si fueron en efectivo (E7-08); los demás tipos no se reversan desde aquí.
 */
function AccionesReverso({ trx, puedeReversar, puedeSolicitarReverso, onReversada }: {
  trx: TransaccionDetalle
  puedeReversar: boolean
  puedeSolicitarReverso: boolean
  onReversada: (espejo: Transaccion | null) => void
}) {
  const idioma = useLanguage()
  if (trx.tipoTransaccion === TIPO_PAGO_CREDITO) {
    return puedeReversar ? <ReversoTransaccion key={trx.idTransaccion} idTransaccion={trx.idTransaccion} onReversada={onReversada} /> : null
  }
  const efectivo = efectivoDeTransaccion(trx.tipoTransaccion)
  if (!puedeSolicitarReverso || !efectivo || trx.idJornadaCaja == null || trx.monto == null) return null
  return <SolicitudReverso key={trx.idTransaccion} idTransaccion={trx.idTransaccion} operacion={etiquetaTipo(trx.tipoTransaccion, idioma)} monto={trx.monto} efectivo={efectivo} />
}
