import type { ReactNode } from 'react'
import { cn } from '@/shared/lib'
import { useTranslate } from '@/shared/i18n/use-translate'
import type { Message } from '@/shared/i18n/catalog'

type Props = {
  columnas: readonly Message[]
  titulo?: string
  className?: string
  children: ReactNode
}

export function TablaParametros({ columnas, titulo, className, children }: Props) {
  const t = useTranslate()
  return <div className="overflow-x-auto">
    <table className={cn('w-full text-left text-sm', className)}>
      {titulo && <caption className="sr-only">{titulo}</caption>}
      <thead className="border-b border-border text-muted-foreground">
        <tr>{columnas.map(label => <th key={label} scope="col" className="p-3">{t(label)}</th>)}</tr>
      </thead>
      {children}
    </table>
  </div>
}
