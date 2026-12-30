import { useState } from 'react'
import { Copy } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'

/**
 * Código de soporte (E0-13): el traceId del backend con su botón para copiarlo. Va dentro de cualquier aviso de error;
 * sin traceId no pinta nada. Solo usa elementos de línea para poder ir dentro de un párrafo.
 */
export function CodigoSoporte({ error }: { error: unknown }) {
  const t = useTranslate()
  const [copiado, setCopiado] = useState(false)
  const codigo = error ? toApiError(error).traceId : undefined
  if (!codigo) return null

  async function copiar(valor: string) {
    try {
      await navigator.clipboard.writeText(valor)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      {t('Código de soporte:') + ' '}<code className="rounded bg-background/60 px-1.5 py-0.5 font-mono">{codigo}</code>
      <button
        type="button"
        onClick={() => void copiar(codigo)}
        className="inline-flex items-center gap-1 underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Copy aria-hidden className="size-3" />
        {copiado ? t('Copiado') : t('Copiar')}
      </button>
    </span>
  )
}
