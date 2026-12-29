import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'
import { etiquetaTipo } from '@/shared/lib/tipos-transaccion'

interface Solicitud {
  antes: Record<string, unknown>
  despues: Record<string, unknown>
}

/**
 * PAR-I01 · Lo que ve quien aprueba: segmento y operación siempre a la vista y lo que rige hoy frente a lo pedido.
 * `despues` trae además el id de quien pide, que no se muestra.
 */
export function ResumenAutorizacion({ solicitud: { antes, despues } }: { solicitud: Solicitud }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const idioma = useLanguage()
  const texto = (valor: unknown) => typeof valor === 'string' && valor ? valor : '—'
  const fecha = (valor: unknown) => typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00Z`).toLocaleDateString(LOCALES[idioma], { timeZone: 'UTC' }) : '—'
  const estado = (datos: Record<string, unknown>) => typeof datos.permitida !== 'boolean' ? t('Sin registro') : datos.permitida ? t('Autorizada') : t('Suspendida')
  const filas = [
    [t('Estado'), estado(antes), estado(despues)],
    [t('Rige desde'), fecha(antes.vigenteDesde), fecha(despues.vigenteDesde)],
    [t('Motivo'), texto(antes.motivo), texto(despues.motivo)],
  ]
  return (
    <section aria-label={t('Cambio propuesto')} className="space-y-3">
      <h2 className="text-lg font-semibold">{t('Segmento {segmento} · {transaccion}', { segmento: String(despues.segmento ?? '—'), transaccion: tKnown(etiquetaTipo(texto(despues.codigoTransaccion))) })}</h2>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('Comparación del estado anterior y el cambio propuesto')}</caption>
          <thead className="bg-muted/50"><tr>{[t('Campo'), t('Antes'), t('Después')].map((c) => <th key={c} scope="col" className="p-3">{c}</th>)}</tr></thead>
          <tbody>
            {filas.map(([campo, previo, nuevo]) => (
              <tr key={campo} className="border-t border-border">
                <th scope="row" className="p-3 font-medium">{campo}</th>
                <td className="max-w-xs break-words p-3">{previo}</td>
                <td className="max-w-xs break-words p-3">{nuevo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
