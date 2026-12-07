import { useEffect } from 'react'
import { useInstitucion } from '@/shared/institucion/useInstitucion'
import { NOMBRE_PENDIENTE } from '@/shared/institucion/institucion.api'
import { useTranslate } from '@/shared/i18n/use-translate'

export function InstitucionDocumentTitle() {
  const t = useTranslate()
  const { data, nombre } = useInstitucion()
  const sistema = t(NOMBRE_PENDIENTE)
  const titulo = data?.nombre ? `${nombre} · ${sistema}` : sistema
  useEffect(() => {
    document.title = titulo
  }, [titulo])
  return null
}
