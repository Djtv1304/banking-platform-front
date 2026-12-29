import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useAuthStore } from '@/features/auth'
import { apiClient, toApiError } from '@/shared/api'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage } from '@/shared/i18n/use-translate'

const base = '/api/v1/parametros/personalizacion'
const pantalla = 'clientes.ficha'
const version = '1'
const etiquetas = z.array(z.object({ clave: z.string(), texto: z.string() }))
const ayuda = z.object({ texto: z.string(), manualClave: z.string().nullable() })

export function useTextosFichaCliente() {
  const usuario = useAuthStore(s => s.user)
  const idioma = LOCALES[useLanguage()]
  const ambito = ['personalizacion', usuario?.idOrganizacion, usuario?.idUsuario, idioma] as const
  const claveEtiqueta = [...ambito, 'etiquetas'] as const
  const claveAyuda = [...ambito, pantalla, version] as const
  const rutaAyuda = `${base}/ayuda/${pantalla}/${version}/${idioma}`
  const opciones = { enabled: Boolean(usuario?.idOrganizacion && usuario.idUsuario), retry: false, gcTime: 0 } as const
  const consultaEtiqueta = useQuery({
    ...opciones, queryKey: claveEtiqueta,
    queryFn: async ({ signal }) => etiquetas.parse((await apiClient.get(`${base}/etiquetas/${idioma}`, { signal })).data),
  })
  const consultaAyuda = useQuery({
    ...opciones, queryKey: claveAyuda,
    queryFn: async ({ signal }) => {
      try {
        return ayuda.parse((await apiClient.get(rutaAyuda, { signal })).data)
      } catch (error) {
        if (toApiError(error).status === 404) return null
        throw error
      }
    },
  })
  return {
    rotulo: consultaEtiqueta.data?.find(entrada => entrada.clave === 'cliente')?.texto,
    textoAyuda: consultaAyuda.data?.texto,
    consultaEtiqueta, consultaAyuda, claveEtiqueta, claveAyuda, rutaAyuda,
    rutaEtiqueta: `${base}/etiquetas/cliente/${idioma}`,
  }
}
