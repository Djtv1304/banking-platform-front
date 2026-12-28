import { useQuery } from '@tanstack/react-query'
import { INSTITUCION_KEY, INSTITUCION_SESION_URL, INSTITUCION_URL, NOMBRE_PENDIENTE, obtenerInstitucion } from '@/shared/institucion/institucion.api'
import { useOrganizacionSesion } from '@/shared/lib'
import { useTranslate } from '@/shared/i18n/use-translate'

/** Caché común para login y encabezado; un fallo no borra la última respuesta válida. */
export function useInstitucion() {
  const t = useTranslate()
  const organizacion = useOrganizacionSesion(estado => estado.id)
  const consulta = useQuery({
    queryKey: organizacion ? [...INSTITUCION_KEY, organizacion] : INSTITUCION_KEY,
    queryFn: ({ signal }) => obtenerInstitucion(signal, organizacion ? INSTITUCION_SESION_URL : INSTITUCION_URL),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })

  return {
    ...consulta,
    nombre: consulta.data?.nombre ?? t(NOMBRE_PENDIENTE),
    sitioWeb: consulta.data?.sitioWeb ?? null,
  }
}
