import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import type { Language } from '@/shared/i18n/language-store'
import type { ReactNode } from 'react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button } from '@/shared/ui'
import { CAJA_KEY } from '@/features/caja/hooks/useCaja'

export interface ResultadoBandeja {
  tono: 'info' | 'error'
  texto: string | ((language: Language) => string)
}

interface EncabezadoBandejaProps {
  titulo: string
  descripcion?: ReactNode
  resultado: ResultadoBandeja | null
  /** Antes de volver a consultar: la bandeja borra el resultado de la acción anterior */
  onActualizar: () => void
}

/** Encabezado de las bandejas del supervisor: título, «Actualizar» y el resultado de la última acción */
export function EncabezadoBandeja({ titulo, descripcion, resultado, onActualizar }: EncabezadoBandejaProps) {
  const t = useTranslate()
  const language = useLanguage()
  const cache = useQueryClient()
  const actualizando = useIsFetching({ queryKey: CAJA_KEY }) > 0

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{titulo}</h1>
          {descripcion && <p className="mt-2 max-w-2xl text-base text-muted-foreground">{descripcion}</p>}
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={actualizando}
          onClick={() => {
            onActualizar()
            void cache.invalidateQueries({ queryKey: CAJA_KEY })
          }}
        >
          <RefreshCw className={cn(actualizando && 'animate-spin')} />
          {t("Actualizar")}
        </Button>
      </header>
      {resultado && <Aviso tono={resultado.tono}>{typeof resultado.texto === 'function' ? resultado.texto(language) : resultado.texto}</Aviso>}
    </>
  )
}
