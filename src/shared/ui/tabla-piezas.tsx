import { useTranslate } from '@/shared/i18n/use-translate'
/** Una fila ya formateada: la denominación, cuántas piezas y su subtotal */
export interface FilaPiezas {
  clave: number | string
  denominacion: string
  piezas: string
  subtotal: string
}

/** Desglose de efectivo por denominación; quien la usa decide cómo nombrar y formatear cada valor */
export function TablaPiezas({ titulo, filas }: { titulo: string; filas: readonly FilaPiezas[] }) {
  const t = useTranslate()
  return (
    <table className="w-full max-w-md text-left text-sm">
      <caption className="sr-only">{titulo}</caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1.5 pr-4 font-medium">{t('Denominación')}</th>
          <th scope="col" className="py-1.5 pr-4 text-right font-medium">{t('Piezas')}</th>
          <th scope="col" className="py-1.5 text-right font-medium">{t('Subtotal')}</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((fila) => (
          <tr key={fila.clave} className="border-t border-border">
            <td className="py-1.5 pr-4">{fila.denominacion}</td>
            <td className="py-1.5 pr-4 text-right tabular-nums">{fila.piezas}</td>
            <td className="py-1.5 text-right tabular-nums">{fila.subtotal}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
