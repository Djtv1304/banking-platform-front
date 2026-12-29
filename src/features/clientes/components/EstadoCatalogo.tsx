import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { Button } from '@/shared/ui'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'

interface EstadoCatalogoProps {
  id: string
  nombre: string
  consulta: {
    error?: unknown
    data: readonly unknown[]
    isFetching: boolean
    isError: boolean
    refetch: () => Promise<unknown>
  }
}

export function EstadoCatalogo({ id, nombre, consulta }: EstadoCatalogoProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const catalogo = localize(nombre)
  if (consulta.isFetching && !consulta.data.length) {
    return <p id={id} role="status" className="text-sm text-muted-foreground">{t('Cargando {catalogo}…', { catalogo })}</p>
  }
  if (consulta.isError) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p id={id} role="alert" className="text-sm text-destructive">{t('No pudimos cargar {catalogo}.', { catalogo })}<CodigoSoporte error={consulta.error} /></p>
        <Button type="button" variant="outline" size="sm" aria-label={t('Reintentar {catalogo}', { catalogo })}
          onClick={() => void consulta.refetch()}>
          {t('Reintentar')}
        </Button>
      </div>
    )
  }
  if (!consulta.data.length) {
    return <p id={id} role="status" className="text-sm text-muted-foreground">{t('No hay {catalogo} disponibles.', { catalogo })}</p>
  }
  return <span id={id} className="sr-only">{t('Catálogo de {catalogo} cargado.', { catalogo })}</span>
}
