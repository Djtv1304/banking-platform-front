import type { Message } from '@/shared/i18n/catalog'
import { ErrorApi } from '@/shared/ui/error-api'
import { useMensajeErrorCliente } from '@/features/clientes/hooks/useMensajeErrorCliente'

export function ErrorCliente({
  error,
  reintentar,
  className,
  mensajeAlternativo,
}: {
  error: unknown
  reintentar?: () => void
  className?: string
  mensajeAlternativo?: Message
}) {
  const mensaje = useMensajeErrorCliente()
  return <ErrorApi error={error} mensaje={mensaje(error, mensajeAlternativo)} reintentar={reintentar} className={className} />
}
