import { useEncargosVigentes } from '@/features/auth/lib/encargos'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso } from '@/shared/ui'

/** Dice por quién se actúa en una pantalla a la que el rol propio no daría esa decisión. */
export function AvisoReemplazo({ acciones }: { acciones: readonly string[] }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const { encargos } = useEncargosVigentes()
  const aplican = encargos.filter((e) => e.acciones.some((a) => acciones.includes(a)))
  if (!aplican.length) return null
  const fecha = (valor: string) => new Date(`${valor}T12:00:00Z`).toLocaleDateString(LOCALES[idioma], { timeZone: 'UTC' })
  return (
    <Aviso>
      {aplican.map((e) => <p key={e.idEncargo}>{t('Actúas por reemplazo de {delegante} hasta el {hasta}.', { delegante: e.delegante, hasta: fecha(e.hasta) })}</p>)}
    </Aviso>
  )
}
