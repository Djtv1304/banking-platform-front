import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'

import { mensajeErrorCaja, obtenerComprobante } from '@/features/caja/api/caja.api'
import { mostrarPdf } from '@/features/caja/lib/comprobante'
import { simularEntregaComprobante } from '@/features/caja/lib/verificacion-comprobante'
import { Button, ErrorApi } from '@/shared/ui'

/** E7-07 · Abre el comprobante en otra pestaña para imprimirlo; desde la segunda vez es una reimpresión */
export function BotonComprobante({
  idTransaccion, texto, etiqueta, compacto = false,
}: {
  idTransaccion: number
  texto?: string
  compacto?: boolean
  /** Nombre accesible cuando el texto solo no basta (una fila de una tabla) */
  etiqueta?: string
}) {
  const language = useLanguage()
  const t = useTranslate()
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState<{ causa: unknown }>()
  const [impreso, setImpreso] = useState<number>()
  const [entrega, setEntrega] = useState<'lista' | 'enviando' | 'simulada' | 'error'>('lista')
  const [errorEntrega, setErrorEntrega] = useState<{ causa: unknown }>()

  async function imprimir() {
    if (abriendo) return
    const pestana = window.open('', '_blank')
    setAbriendo(true)
    setError(undefined)
    try {
      mostrarPdf(await obtenerComprobante(idTransaccion), pestana, `comprobante-${idTransaccion}.pdf`)
      setImpreso(idTransaccion)
      setEntrega('lista')
    } catch (e) {
      pestana?.close()
      setError({ causa: e })
    } finally {
      setAbriendo(false)
    }
  }

  async function simularEntrega() {
    if (entrega === 'enviando' || impreso !== idTransaccion) return
    setEntrega('enviando')
    try {
      await simularEntregaComprobante(idTransaccion)
      setEntrega('simulada')
    } catch (causa) {
      setErrorEntrega({ causa })
      setEntrega('error')
    }
  }

  return (
    <div className="grid justify-items-start gap-1">
      <Button type="button" variant="outline" size={compacto ? 'sm' : 'default'} onClick={() => void imprimir()} disabled={abriendo} aria-label={etiqueta}>
        {abriendo ? t("Abriendo…") : texto ?? t('Imprimir comprobante')}
      </Button>
      {impreso === idTransaccion && (
        <Button type="button" variant="ghost" size="sm" disabled={entrega === 'enviando' || abriendo}
          onClick={() => void simularEntrega()}>
          {t('Simular entrega digital')}
        </Button>
      )}
      {impreso === idTransaccion && entrega === 'simulada' && <p role="status" className="text-sm text-muted-foreground">{t('Simulación registrada. No se envió ningún mensaje.')}</p>}
      {impreso === idTransaccion && entrega === 'error' && errorEntrega && (
        <ErrorApi error={errorEntrega.causa} mensaje={t('No se pudo registrar la entrega simulada.')} />
      )}
      {error && <ErrorApi error={error.causa} mensaje={mensajeErrorCaja(error.causa, 'imprimir comprobantes', false, language)} />}
    </div>
  )
}
