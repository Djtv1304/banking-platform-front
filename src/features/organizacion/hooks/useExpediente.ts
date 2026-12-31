import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { obtenerExpediente, obtenerImpedimentos } from '@/features/organizacion/api/expediente.api'
import type { DeclaracionAlta, TipoExpediente } from '@/features/organizacion/api/expediente.contract'
import { GOBIERNO_KEY } from '@/features/organizacion/hooks/useGobierno'
import { revisarRespuestas, type Respuestas } from '@/features/organizacion/lib/expediente'
import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'

// Trae datos delicados: no queda en la caché al cerrar la ventana
export const useExpediente = (tipo: TipoExpediente, id: number) =>
  useQuery({ queryKey: [...GOBIERNO_KEY, 'expediente', tipo, id], queryFn: ({ signal }) => obtenerExpediente(tipo, id, signal), gcTime: 0, retry: false })

/** Preguntas de impedimentos del alta. Un servidor que aún no las tiene responde 404: el alta sigue sin declaración. */
export function usePreguntas(params: { cargo?: string; tipoComite?: string } | null) {
  const consulta = useQuery({
    queryKey: ['organizacion', 'impedimentos', params?.cargo ?? '', params?.tipoComite ?? ''],
    queryFn: ({ signal }) => obtenerImpedimentos(params!, signal),
    enabled: params !== null,
    retry: false,
  })
  const [errores, setErrores] = useState<Record<string, Message>>({})
  const codigos = params ? consulta.data ?? [] : []
  // Sin las preguntas no se guarda; solo un 404 (servidor antiguo) deja el alta sin declaración
  const sinPreguntas = params !== null && !consulta.data && !(consulta.error && toApiError(consulta.error).status === 404)
  return {
    codigos,
    errores,
    error: params && consulta.error && toApiError(consulta.error).status !== 404 ? consulta.error : null,
    reintentar: () => void consulta.refetch(),
    /** `null` si falta contestar algo; el error queda en su pregunta. */
    preparar(respuestas: Respuestas | undefined): { declaracion?: DeclaracionAlta } | null {
      if (sinPreguntas) {
        setErrores({ '': 'Espera a que carguen las preguntas para guardar.' })
        return null
      }
      const revision = revisarRespuestas(codigos, respuestas)
      setErrores(revision.errores)
      if (!revision.impedimentos) return null
      return codigos.length ? { declaracion: { impedimentos: revision.impedimentos } } : {}
    },
  }
}
