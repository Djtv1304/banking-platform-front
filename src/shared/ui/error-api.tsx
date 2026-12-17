import { useState } from 'react'
import { Copy } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso } from '@/shared/ui/aviso'
import { Button } from '@/shared/ui/button'
import { useTranslate } from '@/shared/i18n/use-translate'

/**
 * Error de una consulta con su código de soporte (E0-13): el traceId del backend, que el usuario copia y soporte busca
 * en los registros (Backend/docs/inventario-registros.md). El detalle técnico nunca se muestra.
 */
export function ErrorApi({ error, reintentar, mensaje, className }: {
  error: unknown
  reintentar?: () => void
  mensaje?: string
  className?: string
}) {
  const t = useTranslate()
  const normalizado = toApiError(error)
  // Solo los errores sintéticos propios, sin detalle externo, tienen texto localizable.
  const mensajeNormalizado = normalizado.status === null && normalizado.code === 'network_error'
    && normalizado.message === 'No pudimos conectarnos con el servidor. Revisa tu conexión.'
    ? t('No pudimos conectarnos con el servidor. Revisa tu conexión.')
    : normalizado.status === null && normalizado.code === 'unknown'
      && normalizado.message === 'Ocurrió un error inesperado. Inténtalo nuevamente.'
      ? t('Ocurrió un error inesperado. Inténtalo nuevamente.')
      : normalizado.message
  const [copiado, setCopiado] = useState(false)

  async function copiar(codigo: string) {
    try {
      await navigator.clipboard.writeText(codigo)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <Aviso tono="error" className={className}>
      <p>{mensaje ?? mensajeNormalizado}</p>
      {normalizado.traceId && (
        <p className="flex flex-wrap items-center gap-2 text-xs">
          {t('Código de soporte:') + ' '}<code className="rounded bg-background/60 px-1.5 py-0.5 font-mono">{normalizado.traceId}</code>
          <button
            type="button"
            onClick={() => void copiar(normalizado.traceId as string)}
            className="inline-flex items-center gap-1 underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Copy aria-hidden className="size-3" />
            {copiado ? t('Copiado') : t('Copiar')}
          </button>
        </p>
      )}
      {reintentar && <Button variant="outline" onClick={reintentar}>{t('Reintentar')}</Button>}
    </Aviso>
  )
}
