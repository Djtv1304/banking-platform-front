import { useAvisosEncargo } from '@/features/organizacion/hooks/useOrganigrama'
import { textoFecha } from '@/features/organizacion/lib/organigrama'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso } from '@/shared/ui'

/** Aviso de fin de los encargos propios (como titular o reemplazo). Sin avisos, o si falla, no ocupa sitio. */
export function AvisosEncargo() {
  const t = useTranslate()
  const idioma = useLanguage()
  const { data } = useAvisosEncargo()
  if (!data?.length) return null
  return (
    <Aviso>
      <p className="font-semibold text-heading">{t('Encargos que terminaron')}</p>
      <ul className="flex flex-col gap-1">
        {data.map((e) => {
          const valores = { sustituto: e.sustituto, delegante: e.delegante, desde: textoFecha(e.desde, idioma), hasta: textoFecha(e.hasta, idioma) }
          return <li key={e.idEncargo}>{e.estado === 'Revocado'
            ? t('Se revocó el encargo de {sustituto} como reemplazo de {delegante} ({desde} a {hasta}).', valores)
            : t('Terminó el encargo de {sustituto} como reemplazo de {delegante} ({desde} a {hasta}).', valores)}</li>
        })}
      </ul>
    </Aviso>
  )
}
