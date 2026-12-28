import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useAuthStatus, useAuthStore } from '@/features/auth'
import { obtenerTemaInstitucional, TEMA_INSTITUCIONAL_KEY } from '@/features/parametros/api/parametros.api'
import { aplicarTemaInstitucional, limpiarTemaInstitucional } from '@/features/parametros/lib/tema-color'

/**
 * Carga el color institucional vigente cuando hay sesión autenticada y lo aplica
 * sobre las variables `--brand-*` de `document.documentElement`.
 */
export function TemaInstitucional() {
  const authenticated = useAuthStatus() === 'authenticated'
  const idOrganizacion = useAuthStore((state) => state.user?.idOrganizacion)
  const consulta = useQuery({
    // Una entrada por cooperativa: al cambiar sin recargar no se reutiliza el color de la anterior
    queryKey: [...TEMA_INSTITUCIONAL_KEY, idOrganizacion],
    queryFn: ({ signal }) => obtenerTemaInstitucional(signal),
    enabled: authenticated,
    retry: false,
  })

  const color = consulta.data?.colorTema
  useEffect(() => {
    // Sin color propio (o aún sin leer) se quita el que hubiera
    if (authenticated && color) aplicarTemaInstitucional(color)
    else limpiarTemaInstitucional()
  }, [authenticated, color])

  return null
}
