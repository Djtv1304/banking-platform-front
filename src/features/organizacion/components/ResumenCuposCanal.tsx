import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { resumenCupos } from '@/features/organizacion/lib/cupos-canal'
import type { EntradaCupoVigencia } from '@/features/organizacion/api/programacion.contract'

const LINEAS = [['agregan', 'Se agregará'], ['modifican', 'Se modificará'], ['quitan', 'Se quitará'], ['sinCambios', 'Sin cambios']] as const

export function ResumenCuposCanal({ vigente, nuevo }: { vigente: EntradaCupoVigencia[]; nuevo: EntradaCupoVigencia[] }) {
  const t = useTranslateKnown()
  const r = resumenCupos(vigente, nuevo)
  return <ul aria-label={t("Resumen de cambios")} className="rounded-lg border border-border p-3 text-sm">{LINEAS.map(([k, titulo]) => r[k].length > 0 && <li key={k}><strong>{t(titulo)}:</strong> {r[k].join(', ')}</li>)}</ul>
}
