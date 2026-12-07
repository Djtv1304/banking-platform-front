import type { ReactNode } from 'react'

type Props = {
  caption: string
  columns: string[]
  rows: Array<{ id: string | number; header: ReactNode; cells: ReactNode[] }>
}

export function TablaCredito({ caption, columns, rows }: Props) {
  return <div className="overflow-x-auto"><table>
    <caption className="text-left font-medium">{caption}</caption>
    <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}>
      <th scope="row">{row.header}</th>
      {row.cells.map((cell, index) => <td key={`${row.id}-${index}`}>{cell}</td>)}
    </tr>)}</tbody>
  </table></div>
}
