import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useMensajeErrorCliente } from '@/features/clientes/hooks/useMensajeErrorCliente'
import { ApiError } from '@/shared/api'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Button } from '@/shared/ui'

export function ErrorClientes({ error, reintentar }: { error: Error; reintentar?: () => void }) {
  const mensaje = useMensajeErrorCliente()
  const t = useTranslate()
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
      <p>{error instanceof ApiError ? mensaje(error) : error.message}</p><CodigoSoporte error={error} />
      {reintentar && <Button type="button" size="sm" variant="outline" onClick={reintentar}>{t('Reintentar')}</Button>}
    </div>
  )
}

export function PaginacionClientes({ page, pageSize, total, cambiar }: {
  page: number
  pageSize: number
  total: number
  cambiar: (page: number) => void
}) {
  const locale = LOCALES[useLanguage()]
  const paginas = Math.max(1, Math.ceil(total / pageSize))
  const t = useTranslate()
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p aria-live="polite">{t(total === 1
          ? 'Página {page} de {paginas} · {total} resultado'
          : 'Página {page} de {paginas} · {total} resultados', {
          page: page.toLocaleString(locale),
          paginas: paginas.toLocaleString(locale),
          total: total.toLocaleString(locale),
        })}</p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={page <= 1} onClick={() => cambiar(page - 1)}>{t('Anterior')}</Button>
        <Button type="button" variant="outline" disabled={page >= paginas} onClick={() => cambiar(page + 1)}>{t('Siguiente')}</Button>
      </div>
    </div>
  )
}
