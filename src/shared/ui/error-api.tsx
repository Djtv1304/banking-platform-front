import { mensajePropio, toApiError } from '@/shared/api'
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
  const propio = mensajePropio(normalizado)
  const mensajeNormalizado = propio ? t(propio) : normalizado.message

  return (
    <Aviso tono="error" className={className} error={error}>
      <p>{mensaje ?? mensajeNormalizado}</p>
      {reintentar && <Button variant="outline" onClick={reintentar}>{t('Reintentar')}</Button>}
    </Aviso>
  )
}
