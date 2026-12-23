import { useEffect } from 'react'
import { useInstitucion } from '@/shared/institucion/useInstitucion'
import { NOMBRE_PENDIENTE } from '@/shared/institucion/institucion.api'
import { useTranslate } from '@/shared/i18n/use-translate'

/** Título de la pestaña: la pantalla abierta (si se indica) va primero, para distinguir pestañas y anunciarla al navegar. */
export function InstitucionDocumentTitle({ pagina }: { pagina?: string }) {
  const t = useTranslate()
  const { data, nombre } = useInstitucion()
  const sistema = t(NOMBRE_PENDIENTE)
  const titulo = [pagina, data?.nombre && nombre, sistema].filter(Boolean).join(' · ')
  useEffect(() => {
    document.title = titulo
  }, [titulo])
  return null
}
