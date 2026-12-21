import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'

import { mensajeErrorCaja, obtenerComprobante } from '@/features/caja/api/caja.api'
import { mostrarPdf } from '@/features/caja/lib/comprobante'
import { Button } from '@/shared/ui'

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

  async function imprimir() {
    if (abriendo) return
    const pestana = window.open('', '_blank')
    setAbriendo(true)
    setError(undefined)
    try {
      mostrarPdf(await obtenerComprobante(idTransaccion), pestana, `comprobante-${idTransaccion}.pdf`)
    } catch (e) {
      pestana?.close()
      setError({ causa: e })
    } finally {
      setAbriendo(false)
    }
  }

  return (
    <div className="grid justify-items-start gap-1">
      <Button type="button" variant="outline" size={compacto ? 'sm' : 'default'} onClick={() => void imprimir()} disabled={abriendo} aria-label={etiqueta}>
        {abriendo ? t("Abriendo…") : texto ?? t('Imprimir comprobante')}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{mensajeErrorCaja(error.causa, 'imprimir comprobantes', false, language)}</p>}
    </div>
  )
}
