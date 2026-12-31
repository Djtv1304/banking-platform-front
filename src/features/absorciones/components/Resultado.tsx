import { useTranslate } from '@/shared/i18n/use-translate'
import { InsigniaEstado } from '@/shared/ui'
import type { Simulacion } from '@/features/absorciones/api/absorciones.contract'

/** Lo que pasaría al absorber: totales de origen y destino, personas repetidas y observaciones */
export function Resultado({ simulacion: s, preparada }: { simulacion: Simulacion; preparada: boolean }) {
  const t = useTranslate()
  // Tras preparar, los socios nuevos ya existen: separar nuevos y unidos dejaría de tener sentido
  const cifras = [
    [t('Clientes en el archivo'), s.clientes],
    ...(preparada ? [] : ([[t('Clientes nuevos'), s.nuevos], [t('Se unen a una persona existente'), s.unidos]] as const)),
    [t('Cuentas'), s.cuentas],
    [t('Total de las cuentas en origen'), s.totalCuentas],
    [t('Balance de origen: deudor'), s.totalDeudor],
    [t('Balance de origen: acreedor'), s.totalAcreedor],
  ] as const

  return (
    <div className="flex flex-col gap-4">
      <InsigniaEstado tono={s.puedeConfirmar ? 'exito' : 'peligro'}>
        {s.puedeConfirmar ? t('Cuadra y se puede confirmar') : t('No se puede confirmar todavía')}
      </InsigniaEstado>
      <dl className="grid gap-3 sm:grid-cols-3">
        {cifras.map(([titulo, valor]) => (
          <div key={titulo} className="rounded-lg border border-border p-3">
            <dt className="text-xs text-muted-foreground">{titulo}</dt>
            <dd className="text-lg font-semibold text-heading">{valor}</dd>
          </div>
        ))}
      </dl>
      {s.cuadre.length > 0 && (
        <table className="w-full text-left text-sm">
          <caption className="text-left font-semibold">{t('Cuadre por cuenta contable')}</caption>
          <thead>
            <tr className="border-b border-border">
              {(['Cuenta contable', 'Balance de origen', 'Suma de las cuentas', 'Diferencia'] as const).map((titulo) => (
                <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.cuadre.map((c) => (
              <tr key={c.codigoCuenta} className={`border-b border-border ${Number(c.diferencia) !== 0 ? 'bg-destructive/10 font-semibold text-destructive' : ''}`}>
                <td className="p-2">{c.codigoCuenta}</td>
                <td className="p-2">{c.saldoBalance}</td>
                <td className="p-2">{c.saldoAnexo ?? '—'}</td>
                <td className="p-2">{c.diferencia}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!preparada && s.repetidos.length > 0 && (
        <div>
          <h3 className="font-semibold">{t('Personas repetidas (se conserva la ficha existente)')}</h3>
          <ul className="list-disc pl-5 text-sm">
            {s.repetidos.map((r) => (
              <li key={r.numeroFila}>{t('Fila {fila}: número anterior {numero}', { fila: r.numeroFila, numero: r.numeroAnterior })}</li>
            ))}
          </ul>
        </div>
      )}
      {s.hallazgos.length > 0 && (
        <div>
          <h3 className="font-semibold text-destructive">{t('Observaciones por corregir')}</h3>
          <ul className="list-disc pl-5 text-sm">
            {s.hallazgos.map((h) => (
              <li key={`${h.anexo}-${h.numeroFila}-${h.motivo}`}>{h.anexo}, {t('fila {fila}', { fila: h.numeroFila })}: {h.motivo}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
