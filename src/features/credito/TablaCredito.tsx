import type { ReactNode } from 'react'

import { cn } from '@/shared/lib'

type Props = {
  caption: string
  columns: string[]
  rows: Array<{ id: string | number; header: ReactNode; cells: ReactNode[] }>
  /** Tablas largas: se desplazan dentro de su marco y conservan el encabezado a la vista */
  acotada?: boolean
}

export function TablaCredito({ caption, columns, rows, acotada }: Props) {
  return <div className={cn('min-w-0 overflow-x-auto rounded-xl border border-border bg-card', acotada && 'max-h-96')}>
    <table className="w-full text-left text-sm tabular-nums">
      <caption className="px-3 py-3 text-left font-semibold text-heading">{caption}</caption>
      <thead className="sticky top-0 bg-card text-muted-foreground"><tr className="border-y border-border">
        {columns.map(column => <th key={column} scope="col" className="px-3 py-3 font-medium">{column}</th>)}
      </tr></thead>
      <tbody>{rows.map(row => <tr key={row.id} className="border-b border-border last:border-b-0">
        <th scope="row" className="px-3 py-3 font-medium text-heading">{row.header}</th>
        {row.cells.map((cell, index) => <td key={`${row.id}-${index}`} className="px-3 py-3 text-heading">{cell}</td>)}
      </tr>)}</tbody>
    </table>
  </div>
}
