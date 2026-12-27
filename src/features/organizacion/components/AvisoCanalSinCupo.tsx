import { useTranslate } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'
import { Aviso } from '@/shared/ui'
import { canalesSinCupo, rutaCuposCanal } from '@/features/organizacion/lib/cupos-canal'
import type { CupoCanal } from '@/features/organizacion/api/productos.contract'

/** Avisa de cada canal sin cupo cuando el subproducto sí tiene cupo en otro canal */
export function AvisoCanalSinCupo({ canales, idSubProducto, enlazar = true }: { canales: CupoCanal[]; idSubProducto: number; enlazar?: boolean }) {
  const t = useTranslate()
  return <>{canalesSinCupo(canales).map((c) => <Aviso key={c.idCanal} tono="error">{t('Sin cupo para {canal}: las operaciones {via} serán rechazadas.', { canal: c.nombreCanal, via: c.codigoCanal === 'ATM' ? t('en ATM') : t('por {canal}', { canal: c.nombreCanal }) })}{enlazar && <> <Link className="underline" to={rutaCuposCanal(idSubProducto)}>{t("Configurar cupos por canal")}</Link></>}</Aviso>)}</>
}
