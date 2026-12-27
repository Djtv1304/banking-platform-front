import { useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { Badge } from '@/shared/ui'
import type { EstadoProducto } from '@/features/organizacion/api/productos.contract'

export function EstadoProductoBadge({ estado, estadoCatalogo }: { estado: EstadoProducto; estadoCatalogo?: string | null }) {
  const t = useTranslate()
  const valor = estadoCatalogo ?? (estado === 'A' ? 'Activo' : 'Suspendido')
  const etiqueta = valor === 'Activo' ? t('Activo') : valor === 'Suspendido' ? t('Suspendido') : valor === 'Retirado' ? t('Retirado') : valor === 'Borrador' ? t('Borrador') : valor
  return (
    <Badge className={cn('h-6 px-2.5', estado === 'A' ? 'bg-primary/15 text-foreground' : 'bg-muted text-muted-foreground')}>
      {etiqueta}
    </Badge>
  )
}
