import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useAuthStatus } from '@/features/auth'
import { obtenerTemaInstitucional, TEMA_INSTITUCIONAL_KEY } from '@/features/parametros/api/parametros.api'
import { aplicarTemaInstitucional, limpiarTemaInstitucional } from '@/features/parametros/lib/tema-color'

/**
 * Carga el color institucional vigente cuando hay sesión autenticada y lo aplica
 * sobre las variables `--brand-*` de `document.documentElement`.
 */
export function TemaInstitucional() {
  const authenticated = useAuthStatus() === 'authenticated'
  const consulta = useQuery({
    queryKey: TEMA_INSTITUCIONAL_KEY,
    queryFn: ({ signal }) => obtenerTemaInstitucional(signal),
    enabled: authenticated,
    retry: false,
  })

  useEffect(() => {
    if (!authenticated) {
      limpiarTemaInstitucional()
      return
    }
    // Sin color propio se quita el que hubiera: puede ser de la cooperativa anterior
    if (consulta.data?.colorTema) aplicarTemaInstitucional(consulta.data.colorTema)
    else if (consulta.data) limpiarTemaInstitucional()
  }, [authenticated, consulta.data])

  return null
}
