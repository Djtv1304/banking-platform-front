import { Link } from 'react-router'

import { Aviso } from '@/shared/ui/aviso'
import { useTranslate } from '@/shared/i18n/use-translate'

export function AvisoRequiereAprobacion({ idSolicitud }: { idSolicitud: number }) {
  const t = useTranslate()
  return <Aviso>{t('Solicitud #{id} pendiente de aprobación. El cambio aún no se aplica.', { id: idSolicitud })}<Link className="w-fit rounded font-medium text-link underline focus-visible:outline-2" to={`/aprobaciones/${idSolicitud}`}>{t('Consultar solicitud')}</Link></Aviso>
}
