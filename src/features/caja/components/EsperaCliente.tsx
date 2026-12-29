import { useState } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'

import type { OperacionPendiente } from '@/features/caja/api/transferencia.contract'
import { formatearFechaHora, referenciaOperacion } from '@/features/caja/lib/formato'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, DialogoConfirmacion, ErrorApi } from '@/shared/ui'

interface Props {
  operacion: OperacionPendiente
  pendiente: boolean
  error: unknown
  mensajeError: string
  alConsultar: () => void
  alNuevo: () => void
}

/** La operación se apartó del perfil del cliente: no se ejecuta hasta que él responda */
export function EsperaCliente({ operacion, pendiente, error, mensajeError, alConsultar, alNuevo }: Props) {
  const language = useLanguage()
  const t = useTranslate()
  const [saliendo, setSaliendo] = useState(false)
  const [consulta, setConsulta] = useState<'en-plazo' | 'fuera-de-plazo'>()
  // Fuera de esta pantalla se pierde la clave del envío: otra captura sería otra orden
  const salida = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname)
  useBeforeUnload((evento) => {
    evento.preventDefault()
    evento.returnValue = ''
  })
  const navegando = salida.state === 'blocked'

  function consultar() {
    if (pendiente) return
    setConsulta(Date.now() > Date.parse(operacion.vence) ? 'fuera-de-plazo' : 'en-plazo')
    alConsultar()
  }
  function cerrar() {
    setSaliendo(false)
    if (navegando) salida.reset()
  }
  const referencia = referenciaOperacion(operacion.idOperacion)

  return (
    <>
      <Aviso>
        <strong className="text-heading">{t('Esperando la confirmación del cliente')}</strong>
        <span>{t('La transferencia todavía no se hizo. El saldo queda reservado hasta que el cliente la confirme, la rechace o venza el plazo.')}</span>
      </Aviso>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">{t('Número de operación')}</dt>
          <dd className="font-semibold text-heading tabular-nums">{referencia}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t('El cliente puede responder hasta')}</dt>
          <dd className="font-semibold text-heading">{formatearFechaHora(operacion.vence, language)}</dd>
        </div>
      </dl>
      {error != null && <ErrorApi error={error} mensaje={mensajeError} />}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {consulta && error == null && (pendiente ? t('Consultando…')
          : consulta === 'en-plazo' ? t('El cliente todavía no ha respondido.')
          : t('El plazo terminó sin respuesta: la transferencia ya no se hará. Consulta más tarde para ver el cierre.'))}
      </p>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="outline" disabled={pendiente} onClick={() => setSaliendo(true)}>{t('Nueva transferencia')}</Button>
        <Button aria-disabled={pendiente} className="aria-disabled:opacity-50" onClick={consultar}>{pendiente ? t('Consultando…') : t('Consultar respuesta')}</Button>
      </div>
      <DialogoConfirmacion
        abierto={saliendo || navegando}
        onAbiertoChange={(abierto) => { if (!abierto) cerrar() }}
        titulo={navegando ? t('¿Salir de esta pantalla?') : t('¿Iniciar otra transferencia?')}
        descripcion={t('La operación {referencia} sigue pendiente de la respuesta del cliente. No la registres de nuevo. Anota su número: al salir de esta pantalla ya no podrás consultarla aquí.', { referencia })}
        textoConfirmar={navegando ? t('Salir') : t('Nueva transferencia')}
        onConfirmar={() => { if (navegando) salida.proceed(); else alNuevo() }}
      />
    </>
  )
}
